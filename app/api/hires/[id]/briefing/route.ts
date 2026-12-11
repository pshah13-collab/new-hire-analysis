import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { generateHireBriefing } from "@/lib/ai/briefing";
import { ensureAnalyses, toBriefingHire } from "@/lib/ai/server";
import { aiSourceLabel } from "@/lib/ai/provider";

// Generates (or regenerates) the AI risk briefing for a hire.
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const hire = await db.newHire.findUnique({
    where: { id },
    include: { tasks: { orderBy: { dueDate: "asc" } }, actions: true },
  });
  if (!hire) return NextResponse.json({ error: "Hire not found" }, { status: 404 });

  // Analyze any check-in comments that haven't been analyzed yet, then
  // build the briefing on top of them.
  const checkIns = await ensureAnalyses(id);
  const briefingData = await generateHireBriefing(
    toBriefingHire({ ...hire, checkIns })
  );

  const source = briefingData.source === "LLM" ? "LLM" : aiSourceLabel();

  const briefing = await db.hireBriefing.upsert({
    where: { newHireId: id },
    create: {
      newHireId: id,
      flightRisk: briefingData.flightRisk,
      summary: briefingData.summary,
      concerns: briefingData.concerns,
      positives: briefingData.positives,
      recommendedActions: briefingData.recommendedActions,
      source,
    },
    update: {
      flightRisk: briefingData.flightRisk,
      summary: briefingData.summary,
      concerns: briefingData.concerns,
      positives: briefingData.positives,
      recommendedActions: briefingData.recommendedActions,
      source,
    },
  });

  return NextResponse.json(briefing);
}
