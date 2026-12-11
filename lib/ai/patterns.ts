// Cross-hire pattern detection — pure data queries, no AI needed for the
// math. This is the "it's not the hires, it's the manager" signal that no
// per-hire view can surface. When an LLM key is configured the dashboard
// phrases these with it; the detection itself stays deterministic.

import { assessRisk, lowScores, overdueTasks } from "@/lib/risk";

export type PatternHire = {
  id: string;
  name: string;
  department: string;
  managerName: string;
  status?: string; // when present, LEFT hires are excluded from patterns
  startDate: Date | string;
  leftDate?: Date | string | null;
  tasks: { completed: boolean; dueDate: Date | string; title: string }[];
  checkIns: {
    completed: boolean;
    dayNumber: number;
    managerScore?: number | null;
    teamScore?: number | null;
    environmentScore?: number | null;
  }[];
};

export type ManagerPattern = {
  manager: string;
  totalHires: number;
  flaggedHires: number;
  lowManagerScores: number; // completed check-ins scoring <=2 on manager
  hireNames: string[];
};

// ---- Quiet departures ------------------------------------------------------
// The indirect signal: a hire leaves in their first 90 days while every
// visible signal was healthy — feedback 3.5+/5, nothing flagged. One such
// exit is noise (new job, relocation, life). Two under the same manager is
// a manager problem that no per-hire view can surface.

export type QuietDeparture = {
  id: string;
  name: string;
  department: string;
  managerName: string;
  leftDate: Date | string;
  tenureDays: number;
  lastAvg: number;
};

export type QuietDepartureManagerPattern = {
  manager: string;
  departures: number;
  names: string[];
};

const QUIET_TENURE_MAX_DAYS = 90;
const QUIET_RECENCY_DAYS = 180;
const QUIET_HEALTHY_AVG = 3.5;
const DAY_MS = 86_400_000;

export function quietDepartures(all: PatternHire[]): QuietDeparture[] {
  const now = new Date();
  const quiet: QuietDeparture[] = [];
  for (const h of all) {
    if (h.status !== "LEFT" || !h.leftDate) continue;
    const left = new Date(h.leftDate);
    const tenureDays = Math.round((left.getTime() - new Date(h.startDate).getTime()) / DAY_MS);
    if (tenureDays < 0 || tenureDays >= QUIET_TENURE_MAX_DAYS) continue;
    if (now.getTime() - left.getTime() > QUIET_RECENCY_DAYS * DAY_MS) continue;

    const completed = h.checkIns
      .filter((c) => c.completed)
      .sort((a, b) => a.dayNumber - b.dayNumber);
    const latest = completed[completed.length - 1];
    if (!latest) continue;
    const scores = [latest.managerScore, latest.teamScore, latest.environmentScore];
    if (scores.some((s) => s == null)) continue;
    const lastAvg = scores.reduce<number>((a, b) => a + (b as number), 0) / scores.length;
    if (lastAvg < QUIET_HEALTHY_AVG) continue;

    quiet.push({
      id: h.id,
      name: h.name,
      department: h.department,
      managerName: h.managerName,
      leftDate: h.leftDate,
      tenureDays,
      lastAvg: Math.round(lastAvg * 10) / 10,
    });
  }
  return quiet.sort((a, b) => new Date(b.leftDate).getTime() - new Date(a.leftDate).getTime());
}

export function quietDepartureManagerPatterns(
  quiet: QuietDeparture[]
): QuietDepartureManagerPattern[] {
  const byManager = new Map<string, QuietDeparture[]>();
  for (const q of quiet) {
    const list = byManager.get(q.managerName) ?? [];
    list.push(q);
    byManager.set(q.managerName, list);
  }
  const patterns: QuietDepartureManagerPattern[] = [];
  for (const [manager, group] of byManager) {
    if (group.length < 2) continue;
    patterns.push({
      manager,
      departures: group.length,
      names: group.map((q) => q.name),
    });
  }
  return patterns.sort((a, b) => b.departures - a.departures);
}

export type DepartmentPattern = {
  department: string;
  hires: number;
  overdueTasks: number;
  avgCheckIn: number | null;
};

export function managerPatterns(hires: PatternHire[]): ManagerPattern[] {  const byManager = new Map<string, PatternHire[]>();
  for (const h of hires) {
    if (h.status === "LEFT") continue;
    const list = byManager.get(h.managerName) ?? [];
    list.push(h);
    byManager.set(h.managerName, list);
  }

  const patterns: ManagerPattern[] = [];
  for (const [manager, group] of byManager) {
    if (group.length < 2) continue;
    const flagged = group.filter((h) => assessRisk(h).atRisk).length;
    const lowManagerScores = group.reduce(
      (sum, h) => sum + lowScores(h).filter((l) => l.question === "Manager").length,
      0
    );
    const flagRate = flagged / group.length;
    if (flagged >= 1 && (flagRate >= 0.5 || lowManagerScores >= 2)) {
      patterns.push({
        manager,
        totalHires: group.length,
        flaggedHires: flagged,
        lowManagerScores,
        hireNames: group.map((h) => h.name),
      });
    }
  }
  return patterns.sort((a, b) => b.flaggedHires - a.flaggedHires || b.totalHires - a.totalHires);
}

export function departmentPatterns(hires: PatternHire[]): DepartmentPattern[] {
  const byDept = new Map<string, PatternHire[]>();
  for (const h of hires) {
    if (h.status === "LEFT") continue;
    const list = byDept.get(h.department) ?? [];
    list.push(h);
    byDept.set(h.department, list);
  }

  const patterns: DepartmentPattern[] = [];
  for (const [department, group] of byDept) {
    const overdueCount = group.reduce((sum, h) => sum + overdueTasks(h).length, 0);
    const scores = group
      .flatMap((h) => h.checkIns)
      .filter((c) => c.completed)
      .flatMap((c) => [c.managerScore, c.teamScore, c.environmentScore])
      .filter((s): s is number => s != null);
    const avgCheckIn =
      scores.length > 0
        ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10
        : null;
    patterns.push({
      department,
      hires: group.length,
      overdueTasks: overdueCount,
      avgCheckIn,
    });
  }
  return patterns
    .filter((p) => p.overdueTasks >= 3 || (p.avgCheckIn != null && p.avgCheckIn <= 3.2))
    .sort((a, b) => b.overdueTasks - a.overdueTasks);
}
