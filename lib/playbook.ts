// The intervention playbook: curated HR plays matched to a hire's
// current signals. Where the risk summary explains the situation, the
// playbook prescribes what to do — always visible on the profile,
// no generation step, one click to run.

export type Play = {
  id: string;
  title: string;
  detail: string;
  owner: string;
  dueInDays: number;
};

export type PlaybookInput = {
  highStake?: boolean;
  latestScores: {
    managerScore: number | null;
    teamScore: number | null;
    environmentScore: number | null;
  } | null;
  missedCheckIns: number;
  overdueTasks: number;
  declining: boolean;
};

// Manager support weighs most everywhere in this product (it dominates
// departure reasons), so the manager plays lead the list.
const MANAGER_PLAYS: Play[] = [
  {
    id: "manager-1-1-reset",
    title: "Reset the 1:1 cadence this week",
    detail:
      "The manager schedules a dedicated 1:1 within 48 hours. Ask only two questions: what should stop, and what should start? The weekly slot is confirmed in writing before the meeting ends.",
    owner: "Manager",
    dueInDays: 2,
  },
  {
    id: "manager-skip-level",
    title: "Hold a skip-level listening conversation",
    detail:
      "HR meets the hire without their manager present to hear the unfiltered version. No promises beyond 'I will look into it'. Themes go back to the manager as patterns, never as quotes.",
    owner: "HR",
    dueInDays: 5,
  },
  {
    id: "manager-coaching",
    title: "Coach the manager on the feedback",
    detail:
      "HRBP reviews the onboarding behavior that produces these scores, framed as patterns. Agree on two concrete behavior changes and set a date to review whether the scores move.",
    owner: "HR",
    dueInDays: 7,
  },
  {
    id: "manager-reporting-options",
    title: "Prepare reporting-line options",
    detail:
      "If scores stay at 2 or below after the plays above, prepare options in writing: move to another team or manager, continue onboarding under a different lead, or plan a respectful exit. Document everything that was tried first.",
    owner: "HR",
    dueInDays: 14,
  },
];

const TEAM_PLAY: Play = {
  id: "team-buddy",
  title: "Pair the hire with an onboarding buddy",
  detail:
    "Pick a friendly teammate outside the reporting line. First step: one informal coffee or call this week. Check back with both after seven days.",
  owner: "Manager",
  dueInDays: 5,
};

const ENVIRONMENT_PLAY: Play = {
  id: "environment-fix",
  title: "Fix the environment friction list",
  detail:
    "Walk through workspace, tools and pace point by point with the hire. Log every friction item, fix the two cheapest this week, and give dates for the rest.",
  owner: "HR",
  dueInDays: 5,
};

const MISSED_PLAY: Play = {
  id: "missed-checkin",
  title: "Re-engage and reschedule the missed check-in",
  detail:
    "Reach out personally — a call, not an email — and reschedule within the week. A missed check-in is often the first visible step toward the door.",
  owner: "HR",
  dueInDays: 2,
};

const OVERDUE_PLAY: Play = {
  id: "overdue-tasks",
  title: "Clear the overdue task blockers",
  detail:
    "Go through each overdue item and classify it: access, training capacity or motivation. Remove what HR can remove and set fresh due dates for the rest.",
  owner: "Manager",
  dueInDays: 5,
};

const DECLINING_PLAY: Play = {
  id: "declining-trend",
  title: "Have a growth and recognition conversation",
  detail:
    "Scores are sliding even though nothing is alarming yet. Hold a forward-looking conversation: one small visible win, one piece of specific recognition, one growth next step.",
  owner: "Manager",
  dueInDays: 5,
};

// Deterministic match, ordered by urgency: manager signals first, then
// the rest. Max 5 plays so the list stays actionable, not academic.
export function matchPlays(input: PlaybookInput): Play[] {
  const plays: Play[] = [];
  const s = input.latestScores;

  if (s && s.managerScore != null && s.managerScore <= 2) {
    plays.push(...MANAGER_PLAYS);
  }
  if (s && s.teamScore != null && s.teamScore <= 2) plays.push(TEAM_PLAY);
  if (s && s.environmentScore != null && s.environmentScore <= 2) {
    plays.push(ENVIRONMENT_PLAY);
  }
  if (input.missedCheckIns > 0) plays.push(MISSED_PLAY);
  if (input.overdueTasks > 0) plays.push(OVERDUE_PLAY);
  if (input.declining) plays.push(DECLINING_PLAY);

  // High-stake roles are hard to backfill — leadership alignment comes
  // first whenever any signal is present.
  if (input.highStake && plays.length > 0) {
    plays.unshift({
      id: "high-stake-alignment",
      title: "Align leadership on retention priority",
      detail:
        "This role is hard to replace. Walk the warning signs and the plays below through the hiring manager and HRBP lead: agree who owns what this week, and pre-plan the coverage option if the signals do not improve.",
      owner: "HR",
      dueInDays: 3,
    });
  }

  return plays.slice(0, 5);
}
