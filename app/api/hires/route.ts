import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { DEFAULT_TASKS, checkInDates, addDays } from "@/lib/onboarding";

const hireInclude = {
  tasks: { orderBy: { dueDate: "asc" as const } },
  checkIns: { orderBy: { dayNumber: "asc" as const } },
};

export async function GET() {
  const hires = await db.newHire.findMany({
    include: hireInclude,
    orderBy: { startDate: "desc" },
  });
  return NextResponse.json(hires);
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim().toLowerCase();
  const role = String(body.role ?? "").trim();
  const department = String(body.department ?? "").trim();
  const managerName = String(body.managerName ?? "").trim();
  const startDateRaw = String(body.startDate ?? "").trim();

  const errors: Record<string, string> = {};
  if (!name) errors.name = "Name is required";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Valid email is required";
  if (!role) errors.role = "Role is required";
  if (!department) errors.department = "Department is required";
  if (!managerName) errors.managerName = "Manager name is required";
  const startDate = new Date(startDateRaw);
  if (!startDateRaw || isNaN(startDate.getTime()))
    errors.startDate = "Valid start date is required";
  if (Object.keys(errors).length > 0)
    return NextResponse.json({ error: "Validation failed", errors }, { status: 400 });

  try {
    const hire = await db.newHire.create({
      data: {
        name,
        email,
        role,
        department,
        managerName,
        startDate,
        highStake: body.highStake === true,
        tasks: {
          create: DEFAULT_TASKS.map((t) => ({
            title: t.title,
            description: t.description,
            dueDate: addDays(startDate, t.dueAfterDays),
          })),
        },
        checkIns: {
          create: checkInDates(startDate).map(({ dayNumber, scheduledDate }) => ({
            dayNumber,
            scheduledDate,
          })),
        },
      },
      include: hireInclude,
    });
    return NextResponse.json(hire, { status: 201 });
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
