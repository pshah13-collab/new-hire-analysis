import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// Adds a follow-up action to a hire's plan (from an AI recommendation or
// written by HR directly).
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const hire = await db.newHire.findUnique({ where: { id } });
  if (!hire) return NextResponse.json({ error: "Hire not found" }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const title = String(body.title ?? "").trim();
  if (!title)
    return NextResponse.json(
      { error: "Validation failed", errors: { title: "Title is required" } },
      { status: 400 }
    );

  let dueDate: Date | null = null;
  if (body.dueDate) {
    const d = new Date(String(body.dueDate));
    if (isNaN(d.getTime()))
      return NextResponse.json(
        { error: "Validation failed", errors: { dueDate: "Valid due date is required" } },
        { status: 400 }
      );
    dueDate = d;
  }

  const action = await db.actionItem.create({
    data: {
      newHireId: id,
      title,
      detail: body.detail ? String(body.detail).trim() : null,
      owner: body.owner ? String(body.owner).trim() : null,
      dueDate,
      source: body.source === "AI" ? "AI" : "HR",
    },
  });
  return NextResponse.json(action, { status: 201 });
}
