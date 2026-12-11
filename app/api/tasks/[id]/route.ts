import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;

  const existing = await db.task.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Task not found" }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};

  if (body.completed !== undefined) {
    data.completed = Boolean(body.completed);
    data.completedAt = body.completed ? new Date() : null;
  }
  if (body.title !== undefined) {
    const title = String(body.title).trim();
    if (!title)
      return NextResponse.json(
        { error: "Validation failed", errors: { title: "Title is required" } },
        { status: 400 }
      );
    data.title = title;
  }
  if (body.description !== undefined)
    data.description = body.description ? String(body.description).trim() : null;
  if (body.dueDate !== undefined) {
    const dueDate = new Date(String(body.dueDate));
    if (isNaN(dueDate.getTime()))
      return NextResponse.json(
        { error: "Validation failed", errors: { dueDate: "Valid due date is required" } },
        { status: 400 }
      );
    data.dueDate = dueDate;
  }

  const task = await db.task.update({ where: { id }, data });
  return NextResponse.json(task);
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    await db.task.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }
}
