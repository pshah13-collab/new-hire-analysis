import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { assessRisk } from "@/lib/risk";
import { RiskBadge, StatusBadge, PriorityBadge } from "@/components/Badges";
import { fmtDate, daysOnBoard } from "@/lib/format";
import { HireStatus } from "@prisma/client";
import AddHireToggle from "@/components/AddHireToggle";
import { leftReasonLabel } from "@/lib/labels";
import { fmtShortDate } from "@/lib/format";

export default function HiresPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hires</h1>
        </div>
        <AddHireToggle />
      </div>
      <Suspense fallback={<div className="h-72 animate-pulse rounded-xl bg-slate-200" />}>
        <HiresTable />
      </Suspense>
    </div>
  );
}

async function HiresTable() {
  const hires = await db.newHire.findMany({
    include: {
      tasks: true,
      checkIns: true,
    },
    orderBy: { startDate: "asc" },
  });

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200 text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-5 py-3">Hire</th>
              <th className="hidden px-5 py-3 md:table-cell">Role</th>
              <th className="hidden px-5 py-3 lg:table-cell">Manager</th>
              <th className="px-5 py-3">Started</th>
              <th className="px-5 py-3">Tasks</th>
              <th className="px-5 py-3">Status</th>
              <th className="px-5 py-3 text-right">Risk</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {hires.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                  No hires yet — add your first one with the button above.
                </td>
              </tr>
            )}
            {hires.map((hire) => {
              const risk = assessRisk(hire);
              const done = hire.tasks.filter((t) => t.completed).length;
              return (
                <tr key={hire.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <Link href={`/hires/${hire.id}`} className="font-medium text-sky-700 hover:underline">
                      {hire.name}
                    </Link>
                    <p className="text-xs text-slate-500">{hire.email}</p>
                  </td>
                  <td className="hidden px-5 py-3 md:table-cell">
                    <p className="text-slate-700">{hire.role}</p>
                    <p className="text-xs text-slate-500">{hire.department}</p>
                  </td>
                  <td className="hidden px-5 py-3 text-slate-600 lg:table-cell">{hire.managerName}</td>
                  <td className="px-5 py-3">
                    <p className="text-slate-700">{fmtDate(hire.startDate)}</p>
                    <p className="text-xs text-slate-500">day {daysOnBoard(hire.startDate)}</p>
                  </td>
                  <td className="px-5 py-3 text-slate-600">
                    {done}/{hire.tasks.length}
                  </td>
                  <td className="px-5 py-3">
                    <StatusBadge status={hire.status} />
                    <PriorityBadge highStake={hire.highStake} />
                    {hire.status === HireStatus.LEFT && (
                      <p className="mt-1 text-xs text-slate-400">
                        {leftReasonLabel(hire.leftReason)}
                        {hire.leftDate ? ` · ${fmtShortDate(hire.leftDate)}` : ""}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <RiskBadge atRisk={risk.atRisk && hire.status === HireStatus.ACTIVE} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
  );
}
