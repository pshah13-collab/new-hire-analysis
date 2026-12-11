import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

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

  const description = body.description ? String(body.description).trim() : null;
  const dueDate = new Date(String(body.dueDate ?? ""));
  if (isNaN(dueDate.getTime()))
    return NextResponse.json(
      { error: "Validation failed", errors: { dueDate: "Valid due date is required" } },
      { status: 400 }
    );

  const task = await db.task.create({
    data: { newHireId: id, title, description, dueDate },
  });
  return NextResponse.json(task, { status: 201 });
}
