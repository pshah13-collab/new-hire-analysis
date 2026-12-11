// Task automation: the tool completes the checklist items it can
// verify on its own, so HR never ticks boxes for things that already
// happened here. Everything else (paperwork, equipment, training)
// stays manual — only a human knows those truly happened.

// Completing the day-N check-in IS the milestone for these tasks —
// the goals conversations happen in the check-in itself.
const MILESTONE_TASKS: Record<number, string[]> = {
  30: ["30-day goals set with manager"],
  60: ["60-day goals review"],
  90: ["90-day review prep"],
};

// Scoring manager support 1-5 is only possible after the first 1:1.
const ANY_CHECKIN_TASKS = ["Meet your manager 1:1"];

// Marks the verifiable tasks for a completed day-N check-in. Idempotent:
// open tasks are completed (flagged autoCompleted), done ones untouched.
// Returns how many tasks were auto-completed.
export async function autoCompleteForCheckIn(
  db: {
    task: {
      findMany: (args: {
        where: { newHireId: string; title: { in: string[] }; completed: boolean };
      }) => Promise<{ id: string }[]>;
      updateMany: (args: {
        where: { id: { in: string[] } };
        data: { completed: boolean; completedAt: Date; autoCompleted: boolean };
      }) => Promise<unknown>;
    };
  },
  newHireId: string,
  dayNumber: number
): Promise<number> {
  const titles = [
    ...(MILESTONE_TASKS[dayNumber] ?? []),
    ...ANY_CHECKIN_TASKS,
  ];
  if (titles.length === 0) return 0;

  const open = await db.task.findMany({
    where: { newHireId, title: { in: titles }, completed: false },
  });
  if (open.length === 0) return 0;

  await db.task.updateMany({
    where: { id: { in: open.map((t) => t.id) } },
    data: { completed: true, completedAt: new Date(), autoCompleted: true },
  });
  return open.length;
}
