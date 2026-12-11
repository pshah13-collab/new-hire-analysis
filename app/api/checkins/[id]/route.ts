import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { CHECKIN_QUESTIONS } from "@/lib/onboarding";
import { analyzeComment } from "@/lib/ai/analysis";
import { checkInAverage } from "@/lib/risk";
import { autoCompleteForCheckIn } from "@/lib/automation";

// Record (or update) a check-in: three scores on 1-5 plus comments.
// A check-in can only be marked complete once all three scores are set.
// Whenever a comment is present, the AI layer analyzes it (sentiment,
// themes, contradiction with the scores) and stores the result.
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const existing = await db.checkIn.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Check-in not found" }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const q of CHECKIN_QUESTIONS) {
    if (body[q.field] !== undefined) {
      const raw = body[q.field];
      if (raw === null || raw === "") {
        data[q.field] = null;
      } else {
        const score = Number(raw);
        if (!Number.isInteger(score) || score < 1 || score > 5) {
          errors[q.field] = "Score must be between 1 and 5";
        } else {
          data[q.field] = score;
        }
      }
    }
  }

  if (body.comments !== undefined)
    data.comments = body.comments ? String(body.comments).trim() : null;

  if (body.completed !== undefined) {
    const completed = Boolean(body.completed);
    if (completed) {
      const merged = { ...existing, ...data } as Record<string, unknown>;
      const missing = CHECKIN_QUESTIONS.filter((q) => merged[q.field] == null);
      if (missing.length > 0) {
        errors.completed = `All three scores are required (missing: ${missing
          .map((q) => q.short)
          .join(", ")})`;
      } else {
        data.completedAt = new Date();
      }
    } else {
      data.completedAt = null;
    }
    data.completed = completed;
  }

  if (Object.keys(errors).length > 0)
    return NextResponse.json({ error: "Validation failed", errors }, { status: 400 });

  // Run the comment analysis on the final comment text (if any) so the
  // stored analysis always matches the stored comment.
  const finalComments = data.comments !== undefined ? (data.comments as string | null) : existing.comments;
  if (finalComments) {
    const merged = { ...existing, ...data };
    const scoreAvg = checkInAverage(merged);
    const analysis = await analyzeComment(finalComments, scoreAvg);
    data.aiAnalysis = analysis;
  } else {
    data.aiAnalysis = null;
  }

  const checkIn = await db.checkIn.update({ where: { id }, data });

  // Milestone tasks the check-in proves are done (goal-setting
  // conversations happen in the check-in) complete themselves.
  if (data.completed === true) {
    await autoCompleteForCheckIn(db, existing.newHireId, existing.dayNumber);
  }

  return NextResponse.json(checkIn);
}
