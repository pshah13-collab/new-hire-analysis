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

export type DepartmentPattern = {
  department: string;
  hires: number;
  overdueTasks: number;
  avgCheckIn: number | null;
};

export function managerPatterns(hires: PatternHire[]): ManagerPattern[] {
  const byManager = new Map<string, PatternHire[]>();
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
