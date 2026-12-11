// Shared onboarding helpers: the default checklist, the check-in
// schedule, and small date utilities used by the API and the seed.

export const CHECKIN_DAYS = [30, 60, 90] as const;

export type DefaultTask = {
  title: string;
  description: string;
  dueAfterDays: number;
};

// The checklist every new hire starts with. `dueAfterDays` is the
// number of days after the start date when the task should be done.
export const DEFAULT_TASKS: DefaultTask[] = [
  {
    title: "Sign offer & return paperwork",
    description: "Contract, tax forms and ID documents",
    dueAfterDays: 0,
  },
  {
    title: "Laptop & account setup",
    description: "IT hands over equipment, logins are created",
    dueAfterDays: 1,
  },
  {
    title: "Meet your manager 1:1",
    description: "Discuss role expectations and first-week goals",
    dueAfterDays: 2,
  },
  {
    title: "Meet the team",
    description: "Introductions with immediate teammates",
    dueAfterDays: 3,
  },
  {
    title: "Complete compliance training",
    description: "Security, privacy and code-of-conduct modules",
    dueAfterDays: 7,
  },
  {
    title: "30-day goals set with manager",
    description: "Written goals agreed for the first month",
    dueAfterDays: 21,
  },
  {
    title: "First solo task delivered",
    description: "Own a small piece of work end to end",
    dueAfterDays: 35,
  },
  {
    title: "60-day goals review",
    description: "Check progress on 30-day goals, set the next milestone",
    dueAfterDays: 55,
  },
  {
    title: "90-day review prep",
    description: "Self-review notes and feedback summary",
    dueAfterDays: 85,
  },
];

// The three questions every check-in asks, scored 1-5.
export const CHECKIN_QUESTIONS = [
  {
    field: "managerScore" as const,
    label: "My manager supports me well",
    short: "Manager",
  },
  {
    field: "teamScore" as const,
    label: "My teammates are friendly and helpful",
    short: "Teammates",
  },
  {
    field: "environmentScore" as const,
    label: "The work environment is good",
    short: "Environment",
  },
];

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

// Check-in dates land on start date + 30 / 60 / 90 days.
export function checkInDates(startDate: Date): { dayNumber: number; scheduledDate: Date }[] {
  return CHECKIN_DAYS.map((dayNumber) => ({
    dayNumber,
    scheduledDate: addDays(startDate, dayNumber),
  }));
}
