// Server-side glue between the AI layer and the database: makes sure
// every completed check-in comment has an analysis stored, and converts
// Prisma rows into the shapes the AI functions expect.

import { db } from "@/lib/db";
import type { CheckIn, Task, ActionItem } from "@prisma/client";
import { checkInAverage } from "@/lib/risk";
import { analyzeComment, parseStoredAnalysis } from "./analysis";
import type { BriefingHire, BriefingTask, BriefingAction, BriefingCheckIn } from "./briefing";

export type CheckedCheckIn = CheckIn & { aiAnalysis: BriefingCheckIn["aiAnalysis"] };

// Backfills missing analyses for a hire's check-ins (persists them) and
// returns all check-ins with parsed analyses attached.
export async function ensureAnalyses(newHireId: string): Promise<CheckedCheckIn[]> {
  const rows = await db.checkIn.findMany({
    where: { newHireId },
    orderBy: { dayNumber: "asc" },
  });

  const result: CheckedCheckIn[] = [];
  for (const ci of rows) {
    let analysis = parseStoredAnalysis(ci.aiAnalysis);
    if (!analysis && ci.completed && ci.comments) {
      analysis = await analyzeComment(ci.comments, checkInAverage(ci));
      if (analysis) {
        await db.checkIn.update({
          where: { id: ci.id },
          data: { aiAnalysis: analysis },
        });
      }
    }
    result.push({ ...ci, aiAnalysis: analysis });
  }
  return result;
}

export function toBriefingHire(
  hire: {
    name: string;
    role: string;
    department: string;
    managerName: string;
    startDate: Date;
    highStake: boolean;
    tasks: Task[];
    checkIns: CheckedCheckIn[];
    actions: ActionItem[];
  }
): BriefingHire {
  return {
    name: hire.name,
    role: hire.role,
    department: hire.department,
    managerName: hire.managerName,
    startDate: hire.startDate,
    highStake: hire.highStake,
    tasks: hire.tasks.map(
      (t): BriefingTask => ({
        title: t.title,
        dueDate: t.dueDate,
        completed: t.completed,
      })
    ),
    checkIns: hire.checkIns,
    actions: hire.actions.map(
      (a): BriefingAction => ({ title: a.title, status: a.status })
    ),
  };
}
