// Generated demo cohort for the seed. The hand-written hires in seed.ts
// tell specific stories; this module pads the dataset to a realistic size
// (~60 hires) so the leadership report's tables and charts have enough rows
// to be readable. Everything is deterministic — same seed, same data.
import { HireStatus, LeftReason, ActionStatus, ActionSource } from "@prisma/client";

type SeedCheckIn = {
  dayNumber: number;
  completed: boolean;
  managerScore?: number;
  teamScore?: number;
  environmentScore?: number;
  comments?: string;
};

type SeedAction = {
  title: string;
  detail?: string;
  owner?: string;
  dueInDays: number;
  status: ActionStatus;
  source: ActionSource;
};

export type SeedHire = {
  name: string;
  email: string;
  role: string;
  department: string;
  managerName: string;
  startDaysAgo: number;
  status?: HireStatus;
  leftDaysAgo?: number;
  leftReason?: LeftReason | null;
  tasksDone?: number;
  extraOverdue?: number;
  checkIns: SeedCheckIn[];
  actions?: SeedAction[];
};

type LowDim = "manager" | "team" | "environment";

const LOW_SCORES: Record<LowDim, { managerScore: number; teamScore: number; environmentScore: number }> = {
  manager: { managerScore: 2, teamScore: 4, environmentScore: 4 },
  team: { managerScore: 4, teamScore: 2, environmentScore: 4 },
  environment: { managerScore: 4, teamScore: 4, environmentScore: 2 },
};

const HEALTHY_30 = [
  "Settling in well. My manager set clear expectations from week one.",
  "Good energy on the team and the onboarding plan actually made sense.",
  "Feel supported. The weekly 1:1s are genuinely useful.",
];
const HEALTHY_60 = [
  "Shipped my first piece of work end to end. Feeling confident.",
  "I know where to go with questions now. Collaboration is easy.",
  "Workload is reasonable and the ramp-up plan is working.",
];
const HEALTHY_90 = [
  "Fully up to speed and owning my area now.",
  "Solid first 90 days — wouldn't change much.",
  "Comfortable with the role, the team and the tools.",
];
const LOW_COMMENTS: Record<LowDim, string[]> = {
  manager: [
    "Haven't had a real 1:1 in weeks. Not sure what success looks like in this role.",
    "My manager is stretched thin — I get direction through scattered Slack threads.",
    "Feedback is rare and vague. I'm mostly guessing at priorities.",
  ],
  team: [
    "The team is friendly but hard to break into. Most work happens in a circle I'm not in.",
    "Nobody has time to pair or answer questions, so I'm figuring it out alone.",
    "Collaboration with the core group hasn't really started yet.",
  ],
  environment: [
    "The floor is loud and chaotic, and my setup keeps failing.",
    "Access and tooling are still broken weeks in. It's hard to do my job.",
    "Too much noise to concentrate, and the equipment needs sorting.",
  ],
};
const RECOVERED_COMMENTS = [
  "The changes made a real difference. I feel supported now.",
  "Things turned around — I finally know what to focus on.",
  "Much better than day 30. The follow-up actually fixed the problem.",
];
const STILL_LOW_COMMENTS = [
  "Some improvement, but the core problem is still there.",
  "Better on paper, but day to day it still feels hard.",
  "We've talked about it a few times, not much has changed yet.",
];
const LEFT_COMMENTS = [
  "Honestly considering other options. This doesn't feel like the right fit so far.",
  "Struggling to see a future here if nothing changes.",
  "The gap between the interview promises and day-to-day reality is big.",
];

const DEPT_ENG = "Engineering";
const DEPT_SALES = "Sales";
const DEPT_FIN = "Finance";
const DEPT_MKT = "Marketing";
const DEPT_SUP = "Support";
const MGR_ROBERT = "Robert Hale";
const MGR_MARCUS = "Marcus Bell";
const MGR_DANA = "Dana Whitfield";
const MGR_ELENA = "Elena Brooks";
const MGR_GRACE = "Grace Miller";

let story = 0;
function nextStory(): number {
  return story++;
}
function pick<T>(arr: T[], i: number): T {
  return arr[i % arr.length];
}
function toEmail(name: string): string {
  return `${name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`;
}
function base(name: string, role: string, department: string, managerName: string, startDaysAgo: number): SeedHire {
  return { name, email: toEmail(name), role, department, managerName, startDaysAgo, checkIns: [] };
}

function healthyCheckIns(s: number, v: number): SeedCheckIn[] {
  const c: SeedCheckIn[] = [];
  if (s >= 32)
    c.push({ dayNumber: 30, completed: true, managerScore: 4, teamScore: 4, environmentScore: 4, comments: pick(HEALTHY_30, v) });
  if (s >= 62)
    c.push({ dayNumber: 60, completed: true, managerScore: 4, teamScore: 5, environmentScore: 4, comments: pick(HEALTHY_60, v) });
  if (s >= 92)
    c.push({ dayNumber: 90, completed: true, managerScore: 5, teamScore: 4, environmentScore: 5, comments: pick(HEALTHY_90, v) });
  return c;
}

function healthyHire(name: string, role: string, dept: string, mgr: string, startDaysAgo: number): SeedHire {
  const v = nextStory();
  return {
    ...base(name, role, dept, mgr, startDaysAgo),
    status: startDaysAgo >= 92 ? HireStatus.COMPLETED : HireStatus.ACTIVE,
    tasksDone: startDaysAgo >= 92 ? 9 : startDaysAgo >= 62 ? 8 : startDaysAgo >= 32 ? 7 : 4,
    checkIns: healthyCheckIns(startDaysAgo, v),
  };
}

type ActionTemplate = { title: string; detail: string; owner: string };

function followUpActions(name: string, mgr: string, low: LowDim, doneDaysAgo: number): SeedAction[] {
  const actions: Record<LowDim, ActionTemplate[]> = {
    manager: [
      {
        title: `Set a recurring weekly 1:1 between ${name} and ${mgr}`,
        detail: "Manager support was the weakest signal at day 30. A protected weekly slot beats ad-hoc check-ins.",
        owner: "HR",
      },
      {
        title: `Walk ${name} through role goals and success criteria`,
        detail: "Expectations were unclear. Manager to share goals and the first-quarter plan.",
        owner: mgr,
      },
    ],
    team: [
      {
        title: `Pair ${name} with an onboarding buddy`,
        detail: "Teammate connection was the weakest signal. A buddy outside the reporting line helps.",
        owner: mgr,
      },
      {
        title: `Pull ${name} into a small project with the core team`,
        detail: "Early collaboration beats scheduled intros for breaking into an existing group.",
        owner: mgr,
      },
    ],
    environment: [
      {
        title: `Fix ${name}'s equipment and workspace setup`,
        detail: "Environment was the weakest signal at day 30. Facilities issues are cheap and fast to fix.",
        owner: "IT",
      },
      {
        title: `Move ${name} to a quieter desk area`,
        detail: "Noise was the main complaint. A quieter cluster removes the daily friction.",
        owner: mgr,
      },
    ],
  };
  return actions[low].map((a, i) => ({
    ...a,
    dueInDays: doneDaysAgo + i,
    status: ActionStatus.DONE,
    source: ActionSource.AI,
  }));
}

function recoveredHire(
  name: string, role: string, dept: string, mgr: string, startDaysAgo: number, low: LowDim
): SeedHire {
  const v = nextStory();
  const s = LOW_SCORES[low];
  const checkIns: SeedCheckIn[] = [
    { dayNumber: 30, completed: true, ...s, comments: pick(LOW_COMMENTS[low], v) },
  ];
  if (startDaysAgo >= 65)
    checkIns.push({
      dayNumber: 60,
      completed: true,
      managerScore: 4,
      teamScore: 4,
      environmentScore: 4,
      comments: pick(RECOVERED_COMMENTS, v),
    });
  if (startDaysAgo >= 92)
    checkIns.push({
      dayNumber: 90,
      completed: true,
      managerScore: 5,
      teamScore: 4,
      environmentScore: 4,
      comments: pick(HEALTHY_90, v),
    });
  return {
    ...base(name, role, dept, mgr, startDaysAgo),
    status: startDaysAgo >= 92 ? HireStatus.COMPLETED : HireStatus.ACTIVE,
    tasksDone: startDaysAgo >= 92 ? 9 : 8,
    checkIns,
    actions: followUpActions(name, mgr, low, -(startDaysAgo - 32)),
  };
}

function notImprovedHire(
  name: string, role: string, dept: string, mgr: string, startDaysAgo: number, low: LowDim
): SeedHire {
  const v = nextStory();
  const s = LOW_SCORES[low];
  return {
    ...base(name, role, dept, mgr, startDaysAgo),
    tasksDone: 8,
    checkIns: [
      { dayNumber: 30, completed: true, ...s, comments: pick(LOW_COMMENTS[low], v) },
      {
        dayNumber: 60,
        completed: true,
        managerScore: s.managerScore >= 3 ? 3 : 2,
        teamScore: s.teamScore >= 3 ? 3 : 2,
        environmentScore: s.environmentScore >= 3 ? 3 : 2,
        comments: pick(STILL_LOW_COMMENTS, v),
      },
    ],
    actions: followUpActions(name, mgr, low, -(startDaysAgo - 32)),
  };
}

function followUpLeftHire(
  name: string, role: string, dept: string, mgr: string, startDaysAgo: number,
  leftDaysAgo: number, leftReason: LeftReason, low: LowDim
): SeedHire {
  const v = nextStory();
  const s = LOW_SCORES[low];
  return {
    ...base(name, role, dept, mgr, startDaysAgo),
    status: HireStatus.LEFT,
    leftDaysAgo,
    leftReason,
    tasksDone: 5,
    checkIns: [{ dayNumber: 30, completed: true, ...s, comments: pick(LOW_COMMENTS[low], v) }],
    actions: followUpActions(name, mgr, low, -(startDaysAgo - 32)),
  };
}

function noFollowLeftHire(
  name: string, role: string, dept: string, mgr: string, startDaysAgo: number,
  leftDaysAgo: number, leftReason: LeftReason | null, low: LowDim
): SeedHire {
  const v = nextStory();
  const s = LOW_SCORES[low];
  return {
    ...base(name, role, dept, mgr, startDaysAgo),
    status: HireStatus.LEFT,
    leftDaysAgo,
    leftReason,
    tasksDone: 4,
    checkIns: [{ dayNumber: 30, completed: true, ...s, comments: pick(LEFT_COMMENTS, v) }],
  };
}

// The quiet exit: checklist done, feedback green all the way, gone before
// day 90. Never flagged — which is exactly why these departures matter in
// clusters: they point at the manager, not the onboarding.
function quietLeftHire(
  name: string, role: string, dept: string, mgr: string, startDaysAgo: number,
  leftDaysAgo: number, leftReason: LeftReason
): SeedHire {
  const v = nextStory();
  return {
    ...base(name, role, dept, mgr, startDaysAgo),
    status: HireStatus.LEFT,
    leftDaysAgo,
    leftReason,
    tasksDone: 9,
    checkIns: healthyCheckIns(startDaysAgo, v),
  };
}

function openHire(
  name: string, role: string, dept: string, mgr: string, startDaysAgo: number, low: LowDim
): SeedHire {
  const v = nextStory();
  const s = LOW_SCORES[low];
  const [a1, a2] = followUpActions(name, mgr, low, 4);
  return {
    ...base(name, role, dept, mgr, startDaysAgo),
    tasksDone: 6,
    checkIns: [{ dayNumber: 30, completed: true, ...s, comments: pick(LOW_COMMENTS[low], v) }],
    actions: [
      { ...a1, status: ActionStatus.OPEN },
      { ...a2, status: ActionStatus.OPEN, dueInDays: a2.dueInDays + 3 },
    ],
  };
}

// ~48 generated hires. Distribution by department/manager is deliberate:
// Marcus Bell is the problem manager (most flags + departures), Dana
// Whitfield the strong one (almost no flags), so the patterns card and the
// leadership report both have something to say.
export function generateCohort(): SeedHire[] {
  return [
    // Engineering — Robert Hale (mixed record)
    healthyHire("Ava Thompson", "Platform Engineer", DEPT_ENG, MGR_ROBERT, 175),
    healthyHire("Liam Carter", "Data Engineer", DEPT_ENG, MGR_ROBERT, 150),
    healthyHire("Sofia Reyes", "Frontend Engineer", DEPT_ENG, MGR_ROBERT, 122),
    healthyHire("Noah Bennett", "QA Engineer", DEPT_ENG, MGR_ROBERT, 96),
    healthyHire("Emily Watson", "DevOps Engineer", DEPT_ENG, MGR_ROBERT, 84),
    healthyHire("Lucas Meyer", "Mobile Engineer", DEPT_ENG, MGR_ROBERT, 47),
    recoveredHire("Zoe Anderson", "Software Engineer", DEPT_ENG, MGR_ROBERT, 130, "manager"),
    recoveredHire("Ethan Cole", "Site Reliability Engineer", DEPT_ENG, MGR_ROBERT, 116, "team"),
    recoveredHire("Chloe Fontaine", "Software Engineer", DEPT_ENG, MGR_ROBERT, 85, "environment"),
    notImprovedHire("Daniel Okafor", "Software Engineer", DEPT_ENG, MGR_ROBERT, 81, "manager"),
    followUpLeftHire("Greta Lindqvist", "Data Engineer", DEPT_ENG, MGR_ROBERT, 50, 12, LeftReason.WORK_CULTURE, "environment"),
    noFollowLeftHire("Henry Adeyemi", "QA Engineer", DEPT_ENG, MGR_ROBERT, 42, 6, LeftReason.TEAM, "team"),
    openHire("Isla Murray", "Software Engineer", DEPT_ENG, MGR_ROBERT, 36, "manager"),
    // Sales — Marcus Bell (problem manager)
    healthyHire("Jack Donovan", "Account Executive", DEPT_SALES, MGR_MARCUS, 68),
    healthyHire("Kara Sato", "Sales Ops Analyst", DEPT_SALES, MGR_MARCUS, 21),
    recoveredHire("Felix Nguyen", "Partnerships Lead", DEPT_SALES, MGR_MARCUS, 102, "team"),
    noFollowLeftHire("Lena Fischer", "Account Executive", DEPT_SALES, MGR_MARCUS, 70, 25, LeftReason.PAY, "manager"),
    // Finance — Dana Whitfield (strong manager, almost no flags)
    healthyHire("Owen Price", "Financial Analyst", DEPT_FIN, MGR_DANA, 182),
    healthyHire("Ruby Nair", "FP&A Analyst", DEPT_FIN, MGR_DANA, 163),
    healthyHire("Milo Kovac", "Payroll Specialist", DEPT_FIN, MGR_DANA, 141),
    healthyHire("Tessa Morgan", "Accounts Payable Specialist", DEPT_FIN, MGR_DANA, 118),
    healthyHire("Arjun Mehta", "Financial Analyst", DEPT_FIN, MGR_DANA, 99),
    healthyHire("Freya Holm", "FP&A Analyst", DEPT_FIN, MGR_DANA, 76),
    healthyHire("Caleb Wright", "Payroll Specialist", DEPT_FIN, MGR_DANA, 52),
    recoveredHire("Naomi Adler", "Financial Analyst", DEPT_FIN, MGR_DANA, 126, "manager"),
    recoveredHire("Jonas Berg", "Accounts Payable Specialist", DEPT_FIN, MGR_DANA, 74, "team"),
    // Marketing — Elena Brooks (decent, some attrition)
    healthyHire("Wren Takahashi", "SEO Specialist", DEPT_MKT, MGR_ELENA, 168),
    healthyHire("Aiden Sullivan", "Brand Manager", DEPT_MKT, MGR_ELENA, 132),
    healthyHire("Pia Moreau", "Growth Analyst", DEPT_MKT, MGR_ELENA, 106),
    healthyHire("Theo van Dijk", "Events Lead", DEPT_MKT, MGR_ELENA, 91),
    healthyHire("Uma Iyer", "Marketing Coordinator", DEPT_MKT, MGR_ELENA, 63),
    healthyHire("Victor Campos", "Content Designer", DEPT_MKT, MGR_ELENA, 34),
    healthyHire("Willa Hayes", "Marketing Coordinator", DEPT_MKT, MGR_ELENA, 17),
    recoveredHire("Xavier Rooney", "Growth Analyst", DEPT_MKT, MGR_ELENA, 127, "environment"),
    recoveredHire("Yara Saleh", "Brand Manager", DEPT_MKT, MGR_ELENA, 71, "team"),
    noFollowLeftHire("Zane Mercer", "Marketing Coordinator", DEPT_MKT, MGR_ELENA, 66, 19, LeftReason.WORK_CULTURE, "team"),
    noFollowLeftHire("Alba Ruiz", "Events Lead", DEPT_MKT, MGR_ELENA, 58, 14, LeftReason.TEAM, "environment"),
    noFollowLeftHire("Bruno Costa", "SEO Specialist", DEPT_MKT, MGR_ELENA, 49, 11, null, "manager"),
    // Support — Grace Miller (good manager)
    healthyHire("Cleo Vandermeer", "Customer Support Specialist", DEPT_SUP, MGR_GRACE, 158),
    healthyHire("Dario Fontana", "Technical Support Engineer", DEPT_SUP, MGR_GRACE, 104),
    healthyHire("Elif Demir", "Community Manager", DEPT_SUP, MGR_GRACE, 88),
    healthyHire("Farid Aziz", "Customer Support Specialist", DEPT_SUP, MGR_GRACE, 61),
    healthyHire("Gwen Randolph", "Customer Success Manager", DEPT_SUP, MGR_GRACE, 29),
    healthyHire("Hugo Lindberg", "Customer Support Specialist", DEPT_SUP, MGR_GRACE, 12),
    healthyHire("Ines Cardoso", "Support Team Lead", DEPT_SUP, MGR_GRACE, 6),
    recoveredHire("Jules Mercier", "Customer Success Manager", DEPT_SUP, MGR_GRACE, 137, "manager"),
    recoveredHire("Kaia Storm", "Technical Support Engineer", DEPT_SUP, MGR_GRACE, 79, "environment"),
    notImprovedHire("Lev Petrov", "Customer Support Specialist", DEPT_SUP, MGR_GRACE, 87, "team"),
    noFollowLeftHire("Nadia Sethi", "Customer Support Specialist", DEPT_SUP, MGR_GRACE, 48, 10, LeftReason.PERSONAL, "manager"),
    // Quiet departures clustering under one manager — healthy feedback,
    // complete checklists, still gone. The dashboard should catch this.
    quietLeftHire("Noor Haddad", "Platform Engineer", DEPT_ENG, "Victor Hale", 95, 40, LeftReason.PERSONAL),
    quietLeftHire("Sam Okoro", "Solutions Architect", DEPT_ENG, "Victor Hale", 75, 28, LeftReason.TEAM),
    healthyHire("Umara Sheikh", "DevOps Engineer", DEPT_ENG, "Victor Hale", 50),
    quietLeftHire("Talia Brooks", "Support Enablement Lead", DEPT_SUP, MGR_GRACE, 70, 25, LeftReason.PERSONAL),
  ];
}
