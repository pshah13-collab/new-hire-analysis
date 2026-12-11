// Outcome classification for the leadership impact report.
//
// For every hire that ever triggered a warning sign, this works out
// whether the follow-up actually helped: did the next check-in (e.g. the
// day-60 feedback after a day-30 intervention) come back healthy, and did
// the hire stay? It also separates hires that were flagged but never
// followed up on — the natural comparison group for leadership.
//
// Everything is derived from existing data (check-in scores over time,
// action completion, hire status, departure date/reason). Nothing extra
// is stored.

import { OVERDUE_TASK_THRESHOLD, LOW_SCORE_THRESHOLD } from "@/lib/risk";

export type OutcomeTask = {
  title: string;
  completed: boolean;
  dueDate: Date | string;
};

export type OutcomeCheckIn = {
  dayNumber: number;
  completed: boolean;
  scheduledDate: Date | string;
  managerScore?: number | null;
  teamScore?: number | null;
  environmentScore?: number | null;
};

export type OutcomeAction = {
  status: string; // OPEN | IN_PROGRESS | DONE | DISMISSED
  completedAt?: Date | string | null;
};

export type OutcomeHire = {
  id: string;
  name: string;
  status: string; // ACTIVE | COMPLETED | LEFT
  startDate?: Date | string;
  leftDate?: Date | string | null;
  leftReason?: string | null;
  tasks: OutcomeTask[];
  checkIns: OutcomeCheckIn[];
  actions: OutcomeAction[];
};

export type OutcomeStatus =
  | "healthy" // never triggered a warning sign
  | "recovered" // flagged → follow-up done → next check-in improved past the low point
  | "self-recovered" // flagged → no follow-up → next check-in improved anyway
  | "not-improved" // flagged → follow-up done → next check-in still low
  | "pending" // flagged → follow-up started but no post-flag check-in yet
  | "unsupported" // flagged → no follow-up and no post-flag data yet
  | "left"; // left before finishing the 90-day program

const DAY_MS = 24 * 60 * 60 * 1000;

// True when a LEFT hire left before finishing the first 90 days. Someone
// who left after day 90 survived the risky window — for the impact report
// they are judged like everyone else (recovered or not), not as an early
// exit. A missing leftDate counts as early (can't prove they made it).
export function leftBeforeDay90(hire: OutcomeHire): boolean {
  if (hire.status !== "LEFT") return false;
  if (!hire.leftDate || !hire.startDate) return true;
  return new Date(hire.leftDate).getTime() < new Date(hire.startDate).getTime() + 90 * DAY_MS;
}

export type HireOutcome = {
  outcome: OutcomeStatus;
  flagged: boolean;
  flagDay: number | null; // day number of the first low check-in
  flaggedByTasks: boolean; // currently 2+ overdue tasks
  followUp: "done" | "open" | "none";
  firstLow: OutcomeCheckIn | null;
  latest: OutcomeCheckIn | null;
  recovered: boolean;
};

export function overdueTaskCount(hire: OutcomeHire, now: Date = new Date()): number {
  return hire.tasks.filter((t) => !t.completed && new Date(t.dueDate) < now).length;
}

function checkInScores(c: OutcomeCheckIn): (number | null)[] {
  return [c.managerScore ?? null, c.teamScore ?? null, c.environmentScore ?? null];
}

function allHealthy(c: OutcomeCheckIn): boolean {
  const scores = checkInScores(c).filter((s) => s != null);
  return scores.length > 0 && scores.every((s) => (s as number) >= 3);
}

function anyLow(c: OutcomeCheckIn): boolean {
  return checkInScores(c).some((s) => s != null && s <= LOW_SCORE_THRESHOLD);
}

// Average of the recorded scores (for trajectory chips). null if none.
export function checkInAvg(c: OutcomeCheckIn): number | null {
  const scores = checkInScores(c).filter((s) => s != null) as number[];
  if (scores.length === 0) return null;
  return Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
}

export function assessOutcome(hire: OutcomeHire, now: Date = new Date()): HireOutcome {
  const completed = hire.checkIns
    .filter((c) => c.completed)
    .sort((a, b) => a.dayNumber - b.dayNumber);

  const firstLow = completed.find((c) => anyLow(c)) ?? null;
  const latest = completed.length > 0 ? completed[completed.length - 1] : null;
  const taskFlagged = overdueTaskCount(hire, now) >= OVERDUE_TASK_THRESHOLD;
  const flagged = firstLow != null || taskFlagged;

  const hasDone = hire.actions.some((a) => a.status === "DONE");
  const hasOpen = hire.actions.some(
    (a) => a.status === "OPEN" || a.status === "IN_PROGRESS"
  );
  const followUp: HireOutcome["followUp"] = hasDone ? "done" : hasOpen ? "open" : "none";

  // Recovery is measured on the first completed check-in AFTER the low
  // point (e.g. day-60 feedback after a day-30 intervention). It requires
  // the scores to actually improve past the low point — not just be
  // acceptable — and the hire to not have left before day 90.
  const post = firstLow
    ? completed.filter((c) => c.dayNumber > firstLow.dayNumber)
    : [];
  const postLatest = post.length > 0 ? post[post.length - 1] : null;
  const lowAvg = firstLow ? checkInAvg(firstLow) : null;
  const postAvg = postLatest ? checkInAvg(postLatest) : null;
  const improved = lowAvg != null && postAvg != null && postAvg > lowAvg;
  const recovered = Boolean(
    firstLow && postLatest && allHealthy(postLatest) && improved
  );

  let outcome: OutcomeStatus;
  if (leftBeforeDay90(hire)) {
    outcome = "left";
  } else if (!flagged) {
    outcome = "healthy";
  } else if (recovered && followUp === "done") {
    outcome = "recovered";
  } else if (recovered && followUp === "none") {
    outcome = "self-recovered";
  } else if (followUp === "none") {
    outcome = "unsupported";
  } else if (postLatest) {
    outcome = "not-improved";
  } else {
    outcome = "pending";
  }

  return {
    outcome,
    flagged,
    flagDay: firstLow?.dayNumber ?? null,
    flaggedByTasks: taskFlagged,
    followUp,
    firstLow,
    latest,
    recovered,
  };
}

export const OUTCOME_LABELS: Record<OutcomeStatus, string> = {
  healthy: "Never flagged",
  recovered: "Recovered after follow-up",
  "self-recovered": "Recovered without follow-up",
  "not-improved": "Followed up, still struggling",
  pending: "Follow-up in progress",
  unsupported: "No follow-up yet",
  left: "Left before day 90",
};

// Sort order for the breakdown: problems first, successes next, open
// items last.
const OUTCOME_ORDER: OutcomeStatus[] = [
  "left",
  "not-improved",
  "unsupported",
  "pending",
  "self-recovered",
  "recovered",
  "healthy",
];

export function outcomeSortRank(outcome: OutcomeStatus): number {
  return OUTCOME_ORDER.indexOf(outcome);
}
