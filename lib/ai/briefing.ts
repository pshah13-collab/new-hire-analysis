// The risk summary: a simple low / medium / high level (derived from an
// internal 0-100 model so it reacts consistently to data), a short
// narrative, concrete concerns/positives, and recommended follow-up
// actions.
//
// The deterministic scoring model is the source of truth for the level
// (auditable, stable). The LLM, when configured, rewrites the narrative
// and may refine the recommended actions; if it fails, the templated
// version is used unchanged.

import { daysOnBoard, daysUntil } from "@/lib/format";
import { aiEnabled, llmComplete, parseJsonFromLlm } from "./provider";
import { analyzeComment } from "./analysis";
import type { CommentAnalysis, HireBriefingData, RecommendedAction } from "./types";

export type BriefingCheckIn = {
  dayNumber: number;
  scheduledDate: Date | string;
  completed: boolean;
  managerScore: number | null;
  teamScore: number | null;
  environmentScore: number | null;
  comments: string | null;
  aiAnalysis: CommentAnalysis | null; // parsed from Json column
};

export type BriefingTask = {
  title: string;
  dueDate: Date | string;
  completed: boolean;
};

export type BriefingAction = {
  title: string;
  status: string; // OPEN | IN_PROGRESS | DONE | DISMISSED
};

export type BriefingHire = {
  name: string;
  role: string;
  department: string;
  managerName: string;
  startDate: Date | string;
  highStake?: boolean;
  tasks: BriefingTask[];
  checkIns: BriefingCheckIn[];
  actions: BriefingAction[];
};

function avg(c: BriefingCheckIn): number | null {
  const s = [c.managerScore, c.teamScore, c.environmentScore];
  if (s.some((x) => x == null)) return null;
  return (s.reduce((a, b) => (a ?? 0) + (b ?? 0), 0) as number) / 3;
}

export function latestCompletedCheckIn(
  checkIns: BriefingCheckIn[]
): BriefingCheckIn | null {
  const done = checkIns.filter((c) => c.completed);
  if (done.length === 0) return null;
  return done.reduce((a, b) => (b.dayNumber > a.dayNumber ? b : a));
}

export function overdueTaskTitles(hire: BriefingHire, now = new Date()): string[] {
  return hire.tasks
    .filter((t) => !t.completed && new Date(t.dueDate) < now)
    .map((t) => t.title);
}

function checkInScoresSentence(c: BriefingCheckIn): string {
  const parts: string[] = [];
  if (c.managerScore != null) parts.push(`manager ${c.managerScore}/5`);
  if (c.teamScore != null) parts.push(`teammates ${c.teamScore}/5`);
  if (c.environmentScore != null) parts.push(`environment ${c.environmentScore}/5`);
  return parts.join(", ");
}

export async function buildBriefingFacts(
  hire: BriefingHire
): Promise<BriefingHire> {
  // Backfill analysis for completed check-ins whose comments were never
  // analyzed (e.g. seeded data), so the briefing always sees the signal.
  const checkIns = await Promise.all(
    hire.checkIns.map(async (c) => {
      if (!c.completed || !c.comments || c.aiAnalysis) return c;
      const analysis = await analyzeComment(c.comments, avg(c));
      return { ...c, aiAnalysis: analysis };
    })
  );
  return { ...hire, checkIns };
}

function scoreRisk(hire: BriefingHire, now = new Date()): {
  risk: number;
  concerns: string[];
  positives: string[];
} {
  let risk = 0;
  const concerns: string[] = [];
  const positives: string[] = [];

  // Numeric check-in signals — the most recent completed check-in weighs
  // most; earlier ones only matter if the newest one is still rough.
  const completed = hire.checkIns
    .filter((c) => c.completed)
    .sort((a, b) => a.dayNumber - b.dayNumber);
  const latest = completed.length > 0 ? completed[completed.length - 1] : null;

  if (latest) {
    const dims: [string, number | null][] = [
      ["Manager support", latest.managerScore],
      ["Teammates", latest.teamScore],
      ["Work environment", latest.environmentScore],
    ];
    for (const [name, score] of dims) {
      if (score == null) continue;
      // Manager signals weigh most: a weak manager relationship is the
      // strongest predictor of an early exit (it dominates the departure
      // reasons in the leadership report), so a low manager score counts
      // more than a low teammates/environment score.
      const isManager = name === "Manager support";
      if (score <= 2) {
        risk += isManager ? 26 : 18;
        concerns.push(`${name} scored ${score}/5 on the day-${latest.dayNumber} check-in`);
      } else if (score === 3) {
        risk += isManager ? 10 : 8;
        concerns.push(`${name} is middling (3/5) on the day-${latest.dayNumber} check-in`);
      } else {
        positives.push(`${name} rated ${score}/5`);
      }
    }

    const analysis = latest.aiAnalysis;
    if (analysis) {
      if (analysis.label === "negative") {
        risk += 10;
        concerns.push(`Latest comment reads negative: ${analysis.note}`);
      } else if (analysis.label === "warning") {
        risk += 5;
        concerns.push(`Latest comment reads mildly negative: ${analysis.note}`);
      } else if (analysis.label === "positive") {
        positives.push("Latest comment reads positive");
      }
      if (analysis.contradictory) {
        risk += 5;
        concerns.push("Comment tone contradicts the numeric scores");
      }
      if (analysis.themes.includes("manager")) risk += 4;
    }

    // Trend between the first and latest completed check-in.
    if (completed.length >= 2) {
      const first = avg(completed[0]);
      const last = avg(latest);
      if (first != null && last != null) {
        const delta = last - first;
        if (delta <= -1) concerns.push("Scores are declining since the first check-in");
        else if (delta >= 1) positives.push("Scores are improving since the first check-in");
      }
    }
  }

  // Overdue tasks.
  const overdue = overdueTaskTitles(hire, now);
  if (overdue.length > 0) {
    risk += Math.min(36, overdue.length * 12);
    concerns.push(
      `${overdue.length} overdue task${overdue.length > 1 ? "s" : ""}: ${overdue
        .slice(0, 3)
        .map((t) => `"${t}"`)
        .join(", ")}`
    );
  } else if (hire.tasks.length > 0) {
    const done = hire.tasks.filter((t) => t.completed).length;
    if (done > 0) positives.push(`${done} of ${hire.tasks.length} onboarding tasks done`);
  }

  // Missed (unscheduled-in-time) check-ins.
  const missed = hire.checkIns.filter(
    (c) => !c.completed && new Date(c.scheduledDate) < now
  );
  if (missed.length > 0) {
    risk += Math.min(20, missed.length * 10);
    for (const m of missed.slice(0, 2)) {
      const late = Math.abs(daysUntil(m.scheduledDate, now));
      concerns.push(`Day ${m.dayNumber} check-in missed — ${late} day${late === 1 ? "" : "s"} overdue`);
    }
  }

  // Follow-through credit: acting on the risk lowers it.
  const doneActions = hire.actions.filter((a) => a.status === "DONE").length;
  const activeActions = hire.actions.filter(
    (a) => a.status === "OPEN" || a.status === "IN_PROGRESS"
  ).length;
  if (doneActions > 0) {
    risk = Math.max(0, risk - Math.min(12, doneActions * 4));
    positives.push(`${doneActions} follow-up action${doneActions > 1 ? "s" : ""} completed`);
  }
  if (activeActions > 0) {
    risk = Math.max(0, risk - Math.min(6, activeActions * 2));
    concerns.push(`${activeActions} follow-up action${activeActions > 1 ? "s" : ""} still open`);
  }

  // High-stake roles (leads, managers, hard-to-replace skills) are the
  // ones an org can least afford to lose — a warning sign there counts
  // for more, so they surface earlier in the bands.
  if (hire.highStake) risk += 14;

  return { risk: Math.max(0, Math.min(97, Math.round(risk))), concerns, positives };
}

function bandFor(risk: number): HireBriefingData["band"] {
  if (risk >= 60) return "high";
  if (risk >= 30) return "medium";
  return "low";
}

// The level HR sees. The numeric score stays internal (it drives the
// level and reacts to completed follow-up actions) but is never shown.
export function riskLevelFor(risk: number): HireBriefingData["band"] {
  return bandFor(risk);
}

function recommendedFor(hire: BriefingHire): RecommendedAction[] {
  const recs: RecommendedAction[] = [];
  const latest = latestCompletedCheckIn(hire.checkIns);
  const overdue = overdueTaskTitles(hire);
  const now = new Date();

  if (latest) {
    if (latest.managerScore != null && latest.managerScore <= 3) {
      recs.push({
        title: `Set a recurring weekly 1:1 between ${hire.name} and ${hire.managerName}`,
        detail: "Manager support is the weakest signal right now. A protected weekly slot beats ad-hoc check-ins.",
        owner: "HR",
        dueInDays: 3,
      });
    }
    if (latest.teamScore != null && latest.teamScore <= 3) {
      recs.push({
        title: `Assign an onboarding buddy for ${hire.name}`,
        detail: `Pick a friendly teammate outside the direct reporting line for informal questions and a first social anchor.`,
        owner: hire.managerName,
        dueInDays: 5,
      });
    }
    if (latest.environmentScore != null && latest.environmentScore <= 3) {
      recs.push({
        title: `Walk through environment concerns with ${hire.name}`,
        detail: "Ask specifically about workspace, tools and pace. Small fixes early (desk, equipment, quiet hours) pay off disproportionately.",
        owner: "HR",
        dueInDays: 5,
      });
    }
  }

  if (overdue.length > 0) {
    recs.push({
      title: "Clear the overdue onboarding tasks",
      detail: `Blockers on: ${overdue.slice(0, 3).join(", ")}. Find out whether it's access, training capacity or motivation.`,
      owner: hire.managerName,
      dueInDays: 5,
    });
  }

  const missed = hire.checkIns.find(
    (c) => !c.completed && new Date(c.scheduledDate) < now
  );
  if (missed) {
    recs.push({
      title: `Schedule the missed day-${missed.dayNumber} check-in this week`,
      detail: "The structured conversation is the main instrument for catching problems — do not let it slide.",
      owner: "HR",
      dueInDays: 2,
    });
  }

  if (recs.length === 0) {
    recs.push({
      title: `Keep momentum — recognize early wins with ${hire.name}`,
      detail: "No warning signs right now. A specific, personal recognition in week one of a new phase prevents quiet disengagement.",
      owner: hire.managerName,
      dueInDays: 7,
    });
  }

  return recs.slice(0, 3);
}

function heuristicNarrative(
  hire: BriefingHire,
  score: { risk: number; concerns: string[]; positives: string[] }
): string {
  const days = daysOnBoard(hire.startDate);
  const latest = latestCompletedCheckIn(hire.checkIns);
  const band = bandFor(score.risk);
  const doneTasks = hire.tasks.filter((t) => t.completed).length;

  const parts: string[] = [
    `${hire.name} is ${days} days into onboarding as ${hire.role} (${hire.department}) under ${hire.managerName}. ${doneTasks} of ${hire.tasks.length} checklist items are done.`,
  ];

  if (latest) {
    const s = checkInScoresSentence(latest);
    if (s) parts.push(`Most recent check-in (day ${latest.dayNumber}): ${s}.`);
  }

  if (band === "high") {
    parts.push(
      `Several independent warning signs line up — treat this as an active retention risk this week, not a waiting matter.`
    );
  } else if (band === "medium") {
    parts.push(
      `One or two soft warning signs, nothing dramatic yet. A short, specific conversation now is much cheaper than a resignation later.`
    );
  } else {
    parts.push(
      `Signals are healthy overall; keep the regular cadence and watch the next check-in.`
    );
  }

  return parts.join(" ");
}

export async function generateHireBriefing(
  hire: BriefingHire
): Promise<HireBriefingData> {
  const facts = await buildBriefingFacts(hire);
  const scored = scoreRisk(facts);
  const band = bandFor(scored.risk);
  const base: HireBriefingData = {
    flightRisk: scored.risk,
    band,
    summary: heuristicNarrative(facts, scored),
    concerns: scored.concerns,
    positives: scored.positives,
    recommendedActions: recommendedFor(facts),
    source: "Built-in analysis",
  };

  if (!aiEnabled()) return base;

  const system = [
    "You are an HR analytics assistant for onboarding. You get structured JSON facts about a new hire in their first 90 days:",
    "profile, onboarding task states, completed 30/60/90 check-ins (three 1-5 scores: manager, teammates, environment; free-text comments with precomputed sentiment),",
    "and follow-up action states. A deterministic model already computed flightRisk — keep it unless the narrative clearly contradicts it.",
    "The UI only shows a Low / Medium / High level derived from that score, so never mention the numeric score in the summary text.",
    'Return ONLY JSON: {"flightRisk": number 0-100, "summary": string (3-4 sentences, direct, no greetings, no numbers for the risk level),',
    '"concerns": string[], "positives": string[],',
    '"recommendedActions": [{"title": string, "detail": string, "owner": "HR"|"Manager"|manager name, "dueInDays": number}] (max 3, concrete and schedulable)}.',
  ].join(" ");

  const user = JSON.stringify({
    hire: {
      name: facts.name,
      role: facts.role,
      department: facts.department,
      managerName: facts.managerName,
      daysOnBoard: daysOnBoard(facts.startDate),
    },
    tasks: facts.tasks.map((t) => ({
      title: t.title,
      completed: t.completed,
      overdue: !t.completed && new Date(t.dueDate) < new Date(),
    })),
    checkIns: facts.checkIns.map((c) => ({
      day: c.dayNumber,
      completed: c.completed,
      scores: { manager: c.managerScore, teammates: c.teamScore, environment: c.environmentScore },
      comment: c.comments,
      analysis: c.aiAnalysis,
      missedByDays: !c.completed && new Date(c.scheduledDate) < new Date()
        ? Math.abs(daysUntil(c.scheduledDate))
        : 0,
    })),
    actions: facts.actions,
    deterministic: { flightRisk: scored.risk, concerns: scored.concerns, positives: scored.positives },
  });

  const reply = await llmComplete(system, user);
  const parsed = parseJsonFromLlm<Record<string, unknown>>(reply);
  if (!parsed) return base;

  const flightRisk =
    typeof parsed.flightRisk === "number"
      ? Math.max(0, Math.min(100, Math.round(parsed.flightRisk)))
      : base.flightRisk;

  const recs = Array.isArray(parsed.recommendedActions)
    ? (parsed.recommendedActions as Record<string, unknown>[])
        .filter((r) => typeof r.title === "string" && r.title.trim())
        .slice(0, 3)
        .map((r) => ({
          title: String(r.title),
          detail: typeof r.detail === "string" ? r.detail : "",
          owner: typeof r.owner === "string" && r.owner.trim() ? r.owner : "HR",
          dueInDays:
            typeof r.dueInDays === "number" && r.dueInDays >= 0 && r.dueInDays <= 30
              ? Math.round(r.dueInDays)
              : 5,
        }))
    : base.recommendedActions;

  return {
    flightRisk,
    band: bandFor(flightRisk),
    summary:
      typeof parsed.summary === "string" && parsed.summary.trim().length > 20
        ? parsed.summary.trim()
        : base.summary,
    concerns: Array.isArray(parsed.concerns)
      ? parsed.concerns.filter((c): c is string => typeof c === "string").slice(0, 6)
      : base.concerns,
    positives: Array.isArray(parsed.positives)
      ? parsed.positives.filter((c): c is string => typeof c === "string").slice(0, 6)
      : base.positives,
    recommendedActions: recs.length > 0 ? recs : base.recommendedActions,
    source: aiEnabled() ? "LLM" : base.source,
  };
}
