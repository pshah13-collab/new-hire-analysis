import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { HireStatus, LeftReason } from "@prisma/client";

const hireInclude = {
  tasks: { orderBy: { dueDate: "asc" as const } },
  checkIns: { orderBy: { dayNumber: "asc" as const } },
};

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  const hire = await db.newHire.findUnique({ where: { id }, include: hireInclude });
  if (!hire) return NextResponse.json({ error: "Hire not found" }, { status: 404 });
  return NextResponse.json(hire);
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const existing = await db.newHire.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Hire not found" }, { status: 404 });

  const data: Record<string, unknown> = {};

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) return bad("name", "Name is required");
    data.name = name;
  }
  if (body.email !== undefined) {
    const email = String(body.email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return bad("email", "Valid email is required");
    data.email = email;
  }
  if (body.role !== undefined) {
    const role = String(body.role).trim();
    if (!role) return bad("role", "Role is required");
    data.role = role;
  }
  if (body.department !== undefined) {
    const department = String(body.department).trim();
    if (!department) return bad("department", "Department is required");
    data.department = department;
  }
  if (body.managerName !== undefined) {
    const managerName = String(body.managerName).trim();
    if (!managerName) return bad("managerName", "Manager name is required");
    data.managerName = managerName;
  }
  if (body.status !== undefined) {
    if (!Object.values(HireStatus).includes(body.status as HireStatus))
      return bad("status", "Invalid status");
    data.status = body.status;
  }
  if (body.highStake !== undefined) {
    data.highStake = Boolean(body.highStake);
  }

  let newStart: Date | null = null;
  if (body.startDate !== undefined) {
    const d = new Date(String(body.startDate));
    if (isNaN(d.getTime())) return bad("startDate", "Valid start date is required");
    newStart = d;
    data.startDate = d;
  }

  if (body.leftDate !== undefined) {
    if (body.leftDate === null || body.leftDate === "") {
      data.leftDate = null;
    } else {
      const d = new Date(String(body.leftDate));
      if (isNaN(d.getTime())) return bad("leftDate", "Valid departure date is required");
      data.leftDate = d;
    }
  }
  if (body.leftReason !== undefined) {
    if (body.leftReason === null || body.leftReason === "") {
      data.leftReason = null;
    } else {
      if (!Object.values(LeftReason).includes(body.leftReason as LeftReason))
        return bad("leftReason", "Invalid reason for leaving");
      data.leftReason = body.leftReason as LeftReason;
    }
  }

  // If the start date moves, shift every *outstanding* task due date and
  // check-in schedule by the same delta. Completed records keep their
  // original dates so history stays honest.
  if (newStart) {
    const deltaMs = newStart.getTime() - existing.startDate.getTime();
    if (deltaMs !== 0) {
      const [openTasks, openCheckIns] = await Promise.all([
        db.task.findMany({ where: { newHireId: id, completed: false } }),
        db.checkIn.findMany({ where: { newHireId: id, completed: false } }),
      ]);
      await db.$transaction([
        ...openTasks.map((t) =>
          db.task.update({
            where: { id: t.id },
            data: { dueDate: new Date(t.dueDate.getTime() + deltaMs) },
          })
        ),
        ...openCheckIns.map((c) =>
          db.checkIn.update({
            where: { id: c.id },
            data: { scheduledDate: new Date(c.scheduledDate.getTime() + deltaMs) },
          })
        ),
      ]);
    }
  }

  // Departure details are required the moment a hire is marked as LEFT,
  // and cleared if they come back (data hygiene).
  const nextStatus = (data.status ?? existing.status) as HireStatus;
  if (nextStatus === HireStatus.LEFT) {
    const leftDate = (data.leftDate ?? existing.leftDate) as Date | null;
    const leftReason = (data.leftReason ?? existing.leftReason) as LeftReason | null;
    if (!leftDate) return bad("leftDate", "Departure date is required when marking a hire as left");
    if (!leftReason) return bad("leftReason", "Reason for leaving is required when marking a hire as left");
    const start = (data.startDate ?? existing.startDate) as Date;
    if (leftDate < start) return bad("leftDate", "Departure date can't be before the start date");
  } else if (data.status !== undefined) {
    data.leftDate = null;
    data.leftReason = null;
  }

  try {
    const hire = await db.newHire.update({
      where: { id },
      data,
      include: hireInclude,
    });
    return NextResponse.json(hire);
  } catch (e: unknown) {
    const code = (e as { code?: string }).code;
    if (code === "P2002") {
      return NextResponse.json(
        { error: "Validation failed", errors: { email: "A hire with this email already exists" } },
        { status: 409 }
      );
    }
    throw e;
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;
  try {
    await db.newHire.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Hire not found" }, { status: 404 });
  }
}

function bad(field: string, message: string) {
  return NextResponse.json(
    { error: "Validation failed", errors: { [field]: message } },
    { status: 400 }
  );
}
