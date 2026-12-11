import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ActionStatus } from "@prisma/client";

type Ctx = { params: Promise<{ id: string }> };

// Follow-through is the whole point: marking actions DONE is what lets a
// flagged hire get back on track.
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;

  const existing = await db.actionItem.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Action not found" }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const data: Record<string, unknown> = {};
  if (body.status !== undefined) {
    if (!Object.values(ActionStatus).includes(body.status as ActionStatus))
      return NextResponse.json(
        { error: "Validation failed", errors: { status: "Invalid status" } },
        { status: 400 }
      );
    data.status = body.status;
    data.completedAt = body.status === "DONE" ? new Date() : null;
  }
  if (body.owner !== undefined) data.owner = body.owner ? String(body.owner).trim() : null;
  if (body.dueDate !== undefined) {
    if (body.dueDate === null) data.dueDate = null;
    else {
      const d = new Date(String(body.dueDate));
      if (isNaN(d.getTime()))
        return NextResponse.json(
          { error: "Validation failed", errors: { dueDate: "Valid due date is required" } },
          { status: 400 }
        );
      data.dueDate = d;
    }
  }

  const action = await db.actionItem.update({ where: { id }, data });
  return NextResponse.json(action);
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    await db.actionItem.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Action not found" }, { status: 404 });
  }
}
