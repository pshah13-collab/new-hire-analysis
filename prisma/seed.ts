// Seeds the database with demo data so the dashboard has something to
// show. Run with: npx prisma db seed
import "dotenv/config";
import { PrismaClient, HireStatus, LeftReason, ActionStatus, ActionSource } from "@prisma/client";
import { DEFAULT_TASKS, addDays, checkInDates } from "../lib/onboarding";
import { analyzeCommentHeuristic } from "../lib/ai/sentiment";
import { parseStoredAnalysis } from "../lib/ai/analysis";
import { generateHireBriefing } from "../lib/ai/briefing";
import { toBriefingHire } from "../lib/ai/server";
import { checkInAverage } from "../lib/risk";
import { generateCohort } from "./seed-cohort";

const db = new PrismaClient();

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

type SeedHire = {
  name: string;
  email: string;
  role: string;
  department: string;
  managerName: string;
  startDaysAgo: number;
  status?: HireStatus;
  leftDaysAgo?: number;
  leftReason?: LeftReason | null;
  // how many checklist items are already done (in template order)
  tasksDone?: number;
  // extra overdue, unfinished tasks to simulate a stalled onboarding
  extraOverdue?: number;
  checkIns: SeedCheckIn[];
  actions?: SeedAction[];
};

const hires: SeedHire[] = [
  {
    name: "Maria Lopez",
    email: "maria.lopez@example.com",
    role: "Data Analyst",
    department: "Finance",
    managerName: "Dana Whitfield",
    startDaysAgo: 75,
    tasksDone: 7,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 5,
        teamScore: 4,
        environmentScore: 4,
        comments: "Feeling welcomed. Manager is very clear about priorities.",
      },
      {
        dayNumber: 60,
        completed: true,
        managerScore: 5,
        teamScore: 5,
        environmentScore: 4,
        comments: "Owning her first report now. Very happy with the team.",
      },
    ],
  },
  {
    name: "James Chen",
    email: "james.chen@example.com",
    role: "Software Engineer",
    department: "Engineering",
    managerName: "Robert Hale",
    startDaysAgo: 40,
    tasksDone: 5,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 2,
        teamScore: 4,
        environmentScore: 4,
        comments:
          "Hasn't had a real 1:1 in two weeks. Doesn't know what to work on next.",
      },
    ],
    actions: [
      {
        title: "Set a recurring weekly 1:1 between James Chen and Robert Hale",
        detail: "Manager support is the weakest signal right now. A protected weekly slot beats ad-hoc check-ins.",
        owner: "HR",
        dueInDays: -2,
        status: ActionStatus.OPEN,
        source: ActionSource.AI,
      },
      {
        title: "Assign an onboarding buddy for James Chen",
        detail: "Pick a friendly teammate outside the direct reporting line for informal questions.",
        owner: "Robert Hale",
        dueInDays: 4,
        status: ActionStatus.OPEN,
        source: ActionSource.AI,
      },
    ],
  },
  {
    name: "Priya Patel",
    email: "priya.patel@example.com",
    role: "Marketing Coordinator",
    department: "Marketing",
    managerName: "Elena Brooks",
    startDaysAgo: 20,
    tasksDone: 3,
    extraOverdue: 2,
    checkIns: [],
    actions: [
      {
        title: "Clear the overdue onboarding tasks",
        detail: "Blockers on paperwork and training. Find out whether it's access, capacity or motivation.",
        owner: "Elena Brooks",
        dueInDays: 5,
        status: ActionStatus.OPEN,
        source: ActionSource.AI,
      },
    ],
  },
  {
    name: "Tom Nguyen",
    email: "tom.nguyen@example.com",
    role: "Customer Support Specialist",
    department: "Support",
    managerName: "Grace Miller",
    startDaysAgo: 10,
    tasksDone: 4,
    checkIns: [],
  },
  {
    name: "Sarah Kim",
    email: "sarah.kim@example.com",
    role: "UX Designer",
    department: "Product",
    managerName: "Robert Hale",
    startDaysAgo: 55,
    tasksDone: 4,
    extraOverdue: 2,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 4,
        teamScore: 3,
        environmentScore: 4,
        comments: "Team is nice but busy; hard to get design reviews scheduled.",
      },
    ],
    actions: [
      {
        title: "Standing weekly design-review slot with the product team",
        detail: "Fixed slot removes the scheduling friction Sarah mentioned at day 30.",
        owner: "Robert Hale",
        dueInDays: -10,
        status: ActionStatus.DONE,
        source: ActionSource.HR,
      },
    ],
  },
  {
    name: "Leo Martinez",
    email: "leo.martinez@example.com",
    role: "Business Analyst",
    department: "Finance",
    managerName: "Dana Whitfield",
    startDaysAgo: 110,
    status: HireStatus.COMPLETED,
    tasksDone: 9,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 4,
        teamScore: 4,
        environmentScore: 4,
        comments: "Good start. Manager set clear expectations from week one.",
      },
      {
        dayNumber: 60,
        completed: true,
        managerScore: 4,
        teamScore: 5,
        environmentScore: 4,
        comments: "Team collaboration is great. Shipped his first analysis.",
      },
      {
        dayNumber: 90,
        completed: true,
        managerScore: 5,
        teamScore: 4,
        environmentScore: 5,
        comments: "Fully settled in. Took over the weekly reporting cycle.",
      },
    ],
  },
  {
    name: "Omar Haddad",
    email: "omar.haddad@example.com",
    role: "Customer Success Manager",
    department: "Support",
    managerName: "Grace Miller",
    startDaysAgo: 68,
    tasksDone: 7,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 3,
        teamScore: 3,
        environmentScore: 2,
        comments:
          "The support floor is overwhelming and my setup keeps crashing. Hard to focus in the first weeks.",
      },
      {
        dayNumber: 60,
        completed: true,
        managerScore: 4,
        teamScore: 4,
        environmentScore: 4,
        comments:
          "Moving to the quieter desk cluster and the new dock made a real difference. Feeling settled now.",
      },
    ],
    actions: [
      {
        title: "Move Omar to the quieter desk cluster and replace his dock",
        detail: "Environment was the weakest signal at day 30. Facilities swap is cheap and immediate.",
        owner: "Grace Miller",
        dueInDays: -34,
        status: ActionStatus.DONE,
        source: ActionSource.AI,
      },
    ],
  },
  {
    name: "Maya Johnson",
    email: "maya.johnson@example.com",
    role: "Content Designer",
    department: "Marketing",
    managerName: "Elena Brooks",
    startDaysAgo: 72,
    tasksDone: 6,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 4,
        teamScore: 2,
        environmentScore: 3,
        comments:
          "Haven't really connected with the team yet. Most collaboration happens in a group I'm not part of.",
      },
      {
        dayNumber: 60,
        completed: true,
        managerScore: 4,
        teamScore: 4,
        environmentScore: 4,
        comments:
          "The design guild pairing changed everything — I finally feel part of the team.",
      },
    ],
  },
  {
    name: "Ben Ortiz",
    email: "ben.ortiz@example.com",
    role: "Financial Analyst",
    department: "Finance",
    managerName: "Dana Whitfield",
    startDaysAgo: 100,
    status: HireStatus.COMPLETED,
    tasksDone: 9,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 2,
        teamScore: 3,
        environmentScore: 3,
        comments:
          "Hasn't had a real conversation with his manager yet. Unclear what success looks like in the role.",
      },
      {
        dayNumber: 60,
        completed: true,
        managerScore: 4,
        teamScore: 4,
        environmentScore: 4,
        comments:
          "Weekly 1:1s made a real difference. Finally knows what to prioritize and feels supported.",
      },
      {
        dayNumber: 90,
        completed: true,
        managerScore: 5,
        teamScore: 4,
        environmentScore: 4,
        comments: "Owning the monthly variance report now. Confident and settled in.",
      },
    ],
    actions: [
      {
        title: "Set a recurring weekly 1:1 between Ben Ortiz and Dana Whitfield",
        detail: "Manager support was the weakest signal at day 30. A protected weekly slot beats ad-hoc check-ins.",
        owner: "Dana Whitfield",
        dueInDays: -70,
        status: ActionStatus.DONE,
        source: ActionSource.AI,
      },
      {
        title: "Share the role success criteria with Ben Ortiz",
        detail: "Expectations were unclear. Manager to walk through goals and the first-quarter plan.",
        owner: "Dana Whitfield",
        dueInDays: -68,
        status: ActionStatus.DONE,
        source: ActionSource.AI,
      },
    ],
  },
  {
    name: "Nina Park",
    email: "nina.park@example.com",
    role: "Account Executive",
    department: "Sales",
    managerName: "Marcus Bell",
    startDaysAgo: 35,
    status: HireStatus.LEFT,
    leftDaysAgo: 5,
    leftReason: LeftReason.MANAGER,
    tasksDone: 4,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 2,
        teamScore: 2,
        environmentScore: 3,
        comments:
          "Feeling lost. No real onboarding plan, manager cancelled their 1:1s twice this month.",
      },
    ],
  },
  {
    name: "Casey Walsh",
    email: "casey.walsh@example.com",
    role: "Account Manager",
    department: "Sales",
    managerName: "Marcus Bell",
    startDaysAgo: 45,
    status: HireStatus.LEFT,
    leftDaysAgo: 5,
    leftReason: LeftReason.MANAGER,
    tasksDone: 4,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 3,
        teamScore: 2,
        environmentScore: 3,
        comments:
          "My manager cancelled our 1:1s twice this month and I heard about a process change through Slack instead of from her. Considering other offers.",
      },
    ],
  },
  {
    name: "Alex Rivera",
    email: "alex.rivera@example.com",
    role: "Sales Development Rep",
    department: "Sales",
    managerName: "Marcus Bell",
    startDaysAgo: 45,
    status: HireStatus.LEFT,
    leftDaysAgo: 14,
    leftReason: LeftReason.WORK_CULTURE,
    tasksDone: 3,
    checkIns: [
      {
        dayNumber: 30,
        completed: true,
        managerScore: 3,
        teamScore: 2,
        environmentScore: 1,
        comments:
          "Says the floor is chaotic and nobody had time for him. Left two weeks later.",
      },
    ],
    actions: [
      {
        title: "Walk through environment concerns with Alex",
        detail: "The floor was chaotic; too little was done too late. A retention post-mortem is worth it.",
        owner: "HR",
        dueInDays: -20,
        status: ActionStatus.DONE,
        source: ActionSource.AI,
      },
    ],
  },
];

// Pad the 12 hand-written stories with a deterministic generated cohort
// (~48 more hires) so the leadership report has enough rows to read well.
hires.push(...generateCohort());

async function main() {
  console.log("Clearing existing data...");
  await db.actionItem.deleteMany();
  await db.hireBriefing.deleteMany();
  await db.checkIn.deleteMany();
  await db.task.deleteMany();
  await db.newHire.deleteMany();

  const now = new Date();

  for (const seed of hires) {
    const startDate = addDays(now, -seed.startDaysAgo);

    const tasks = DEFAULT_TASKS.map((t, i) => {
      const dueDate = addDays(startDate, t.dueAfterDays);
      // the first `tasksDone` items are completed; of the rest, the
      // first `extraOverdue` become overdue (due date already passed)
      const completed = i < (seed.tasksDone ?? 0);
      const forcedOverdue = !completed && i < (seed.tasksDone ?? 0) + (seed.extraOverdue ?? 0);
      return {
        title: t.title,
        description: t.description,
        dueDate: forcedOverdue ? addDays(now, -i - 1) : dueDate,
        completed,
        completedAt: completed ? addDays(dueDate, -1) : null,
      };
    });

    const checkIns = checkInDates(startDate).map(({ dayNumber, scheduledDate }) => {
      const record = seed.checkIns.find((c) => c.dayNumber === dayNumber);
      // a check-in whose scheduled date passed without a record stays open
      if (!record) {
        return { dayNumber, scheduledDate, completed: false };
      }
      const comments = record.comments ?? null;
      const scoreAvg = comments
        ? checkInAverage({
            dayNumber,
            completed: true,
            managerScore: record.managerScore ?? null,
            teamScore: record.teamScore ?? null,
            environmentScore: record.environmentScore ?? null,
          })
        : null;
      return {
        dayNumber,
        scheduledDate,
        completed: record.completed,
        managerScore: record.managerScore ?? null,
        teamScore: record.teamScore ?? null,
        environmentScore: record.environmentScore ?? null,
        comments,
        completedAt: record.completed ? scheduledDate : null,
        aiAnalysis: comments
          ? analyzeCommentHeuristic(comments, scoreAvg)
          : undefined,
      };
    });

    const actions = (seed.actions ?? []).map((a) => ({
      title: a.title,
      detail: a.detail ?? null,
      owner: a.owner ?? null,
      dueDate: addDays(now, a.dueInDays),
      status: a.status,
      source: a.source,
      completedAt: a.status === ActionStatus.DONE ? addDays(now, a.dueInDays) : null,
    }));

    const hire = await db.newHire.create({
      data: {
        name: seed.name,
        email: seed.email,
        role: seed.role,
        department: seed.department,
        managerName: seed.managerName,
        startDate,
        status: seed.status ?? HireStatus.ACTIVE,
        // Leads / managers / scarce-skill titles get priority retention.
        highStake: /lead|manager|head|director|principal|architect/i.test(seed.role),
        leftDate: seed.leftDaysAgo != null ? addDays(now, -seed.leftDaysAgo) : null,
        leftReason: seed.leftDaysAgo != null ? seed.leftReason ?? null : null,
        tasks: { create: tasks },
        checkIns: { create: checkIns },
        actions: { create: actions },
      },
    });

    console.log(
      `Seeded ${hire.name} (${seed.startDaysAgo} days in, status ${hire.status})`
    );
  }

  // Pre-generate risk summaries with the same built-in pipeline the app
  // uses (forced to the deterministic, no-LLM path) for about half of the
  // reviewable hires — a fresh install then has a mix of Low / Medium /
  // High summaries to look at, while the rest wait for HR to generate
  // them on demand.
  process.env.AI_PROVIDER = "none";

  const seeded = await db.newHire.findMany({
    include: { tasks: true, checkIns: { orderBy: { dayNumber: "asc" } }, actions: true },
    orderBy: { createdAt: "asc" },
  });

  const reviewable = seeded.filter(
    (h) => h.checkIns.filter((c) => c.completed).length >= 1
  );

  // Store every Medium/High summary plus every third Low one — flagged
  // hires are exactly who HR would have run the summary for, and the
  // remaining gaps show the on-demand generation flow.
  let lowIndex = 0;
  const bands = { low: 0, medium: 0, high: 0 };
  for (const h of reviewable) {
    const checked = {
      ...h,
      checkIns: h.checkIns.map((c) => ({
        ...c,
        aiAnalysis: parseStoredAnalysis(c.aiAnalysis),
      })),
    };
    const briefing = await generateHireBriefing(toBriefingHire(checked));
    if (briefing.band === "low" && lowIndex++ % 3 !== 0) continue;
    await db.hireBriefing.create({
      data: {
        newHireId: h.id,
        flightRisk: briefing.flightRisk,
        summary: briefing.summary,
        concerns: briefing.concerns,
        positives: briefing.positives,
        recommendedActions: briefing.recommendedActions,
        source: briefing.source,
      },
    });
    bands[briefing.band]++;
  }
  console.log(
    `Seeded ${bands.low + bands.medium + bands.high} risk summaries (low: ${bands.low}, medium: ${bands.medium}, high: ${bands.high})`
  );

  console.log("Done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
