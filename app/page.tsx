import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { assessRisk, checkInAverage, overdueTasks } from "@/lib/risk";
import { managerPatterns, departmentPatterns, quietDepartures, quietDepartureManagerPatterns } from "@/lib/ai/patterns";
import { RiskBadge, PriorityBadge } from "@/components/Badges";
import { fmtDate, daysOnBoard, fmtShortDate } from "@/lib/format";
import { HireStatus } from "@prisma/client";

export default function DashboardPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}

function PageSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-9 w-56 animate-pulse rounded-lg bg-slate-200" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-xl bg-slate-200" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  accent,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: "red" | "green" | "sky" | "slate";
}) {
  const accents = {
    red: "text-red-600",
    green: "text-emerald-600",
    sky: "text-sky-600",
    slate: "text-slate-800",
  };
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 text-3xl font-bold ${accents[accent ?? "slate"]}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

async function DashboardContent() {
  const hires = await db.newHire.findMany({
    include: {
      tasks: { orderBy: { dueDate: "asc" } },
      checkIns: { orderBy: { dayNumber: "asc" } },
      actions: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { startDate: "asc" },
  });

  const relevant = hires.filter((h) => h.status !== HireStatus.LEFT);
  const active = hires.filter((h) => h.status === HireStatus.ACTIVE);

  const assessments = hires.map((h) => ({ hire: h, risk: assessRisk(h) }));
  const atRisk = assessments
    .filter((a) => a.risk.atRisk && a.hire.status === HireStatus.ACTIVE)
    // High-stake roles sort first — they are the ones hardest to replace.
    .sort((a, b) => Number(b.hire.highStake ?? false) - Number(a.hire.highStake ?? false));

  const onTrackHires = active.filter((h) => !assessRisk(h).atRisk);
  const onTrack = onTrackHires.length;
  const atRiskCount = active.filter((h) => assessRisk(h).atRisk).length;

  const openActions = active
    .flatMap((h) => h.actions)
    .filter((a) => a.status === "OPEN" || a.status === "IN_PROGRESS");
  const overdueActions = openActions.filter(
    (a) => a.dueDate && new Date(a.dueDate) < new Date()
  );

  // Cross-hire patterns — the "it's not the hires, it's the manager" signal.
  const mgrPatterns = managerPatterns(hires);
  const deptPatterns = departmentPatterns(hires);
  // Quiet departures: left early with healthy feedback — invisible in
  // every per-hire view, loud when they cluster under one manager.
  const quietMgrPatterns = quietDepartureManagerPatterns(quietDepartures(hires));

  const allTasks = relevant.flatMap((h) => h.tasks);
  const taskCompletion =
    allTasks.length > 0 ? Math.round((allTasks.filter((t) => t.completed).length / allTasks.length) * 100) : null;

  const completedCheckIns = relevant.flatMap((h) => h.checkIns).filter((c) => c.completed);
  const overallAvg =
    completedCheckIns.length > 0
      ? (
          completedCheckIns.reduce((sum, c) => sum + (checkInAverage(c) ?? 0), 0) /
          completedCheckIns.length
        ).toFixed(1)
      : null;
  const dimAvg = (field: "managerScore" | "teamScore" | "environmentScore") => {
    const vals = completedCheckIns.map((c) => c[field]).filter((v): v is number => v != null);
    if (vals.length === 0) return "—";
    return (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1);
  };

  // Check-ins that should happen now or are already missed, across active hires
  const dueCheckIns = active
    .flatMap((h) =>
      h.checkIns
        .filter((c) => !c.completed)
        .map((c) => ({ hire: h, checkIn: c, days: Math.round((Date.now() - new Date(c.scheduledDate).getTime()) / 86400000) }))
    )
    .filter((x) => x.days >= -3)
    .sort((a, b) => b.days - a.days)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Overview</h1>
        </div>
        <Link
          href="/impact"
          className="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          Impact →
        </Link>
        <Link
          href="/hires"
          className="rounded-md border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
        >
          Manage hires →
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active hires" value={String(active.length)} />
        <StatCard label="On track" value={String(onTrack)} accent="green" />
        <StatCard label="At risk" value={String(atRiskCount)} accent={atRiskCount > 0 ? "red" : "green"} />
        <StatCard
          label="Task completion"
          value={taskCompletion == null ? "—" : `${taskCompletion}%`}
          sub={`${allTasks.filter((t) => t.completed).length} of ${allTasks.length} tasks`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="font-semibold">Average check-in scores</h2>
          <p className="text-xs text-slate-500">{completedCheckIns.length} completed</p>
          <p className="mt-4 text-4xl font-bold text-slate-800">{overallAvg ?? "—"}</p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Manager support</dt>
              <dd className="font-semibold">{dimAvg("managerScore")}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Teammates</dt>
              <dd className="font-semibold">{dimAvg("teamScore")}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">Work environment</dt>
              <dd className="font-semibold">{dimAvg("environmentScore")}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-3">
          <header className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold">Check-ins to run now</h2>
          </header>
          <ul className="divide-y divide-slate-100">
            {dueCheckIns.length === 0 && (
              <li className="px-5 py-6 text-sm text-slate-500">Nothing due. All caught up.</li>
            )}
            {dueCheckIns.map(({ hire, checkIn, days }) => (
              <li key={checkIn.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <Link href={`/hires/${hire.id}`} className="text-sm font-medium text-sky-700 hover:underline">
                    {hire.name}
                  </Link>
                  <p className="text-xs text-slate-500">
                    Day {checkIn.dayNumber} check-in · target {fmtDate(checkIn.scheduledDate)}
                  </p>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                    days > 0 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                  }`}
                >
                  {days > 0 ? `${days}d overdue` : days === 0 ? "Due today" : `In ${Math.abs(days)}d`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold">At-risk hires</h2>
            <p className="text-xs text-slate-500">
              {openActions.length} open follow-up{openActions.length === 1 ? "" : "s"}
              {overdueActions.length > 0 ? ` · ${overdueActions.length} overdue` : ""}
            </p>
        </header>
        <ul className="divide-y divide-slate-100">
          {atRisk.length === 0 && (
            <li className="px-5 py-6 text-sm text-slate-500">No active hires are at risk right now.</li>
          )}
          {atRisk.map(({ hire, risk }) => {
            const overdue = overdueTasks(hire).length;
            const openForHire = hire.actions.filter(
              (a) => a.status === "OPEN" || a.status === "IN_PROGRESS"
            ).length;
            return (
              <li key={hire.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link href={`/hires/${hire.id}`} className="font-medium text-sky-700 hover:underline">
                      {hire.name}
                    </Link>
                    <PriorityBadge highStake={hire.highStake} />
                    <span className="text-xs text-slate-500">
                      {hire.role} · day {daysOnBoard(hire.startDate)} · manager {hire.managerName}
                    </span>
                  </div>
                  <ul className="mt-1 list-inside list-disc text-sm text-red-600">
                    {risk.reasons.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ul>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <RiskBadge atRisk />
                  <span className="text-xs text-slate-400">
                    {overdue > 0 ? `${overdue} overdue tasks · ` : ""}
                    {openForHire > 0 ? `${openForHire} open action${openForHire === 1 ? "" : "s"} · ` : ""}
                    next check-in{" "}
                    {fmtShortDate(hire.checkIns.find((c) => !c.completed)?.scheduledDate ?? hire.startDate)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold">Patterns across hires</h2>
        </header>
        <div className="grid gap-4 px-5 py-4 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Manager signals</p>
            {mgrPatterns.length === 0 && quietMgrPatterns.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No manager-level pattern in the current data.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {quietMgrPatterns.map((p) => (
                  <li key={p.manager} className="rounded-lg border border-amber-100 bg-amber-50/60 p-3">
                    <p className="text-sm font-semibold text-slate-800">{p.manager}</p>
                    <p className="text-xs text-amber-700">
                      {p.departures} hires left in their first 90 days despite healthy check-in scores —
                      the pattern points at the manager, not the onboarding
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{p.names.join(", ")}</p>
                  </li>
                ))}
                {mgrPatterns.map((p) => (
                  <li key={p.manager} className="rounded-lg border border-red-100 bg-red-50/60 p-3">
                    <p className="text-sm font-semibold text-slate-800">{p.manager}</p>
                    <p className="text-xs text-red-700">
                      {p.flaggedHires} of {p.totalHires} recent hires flagged
                      {p.lowManagerScores > 0 ? ` · ${p.lowManagerScores} low manager-support scores` : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{p.hireNames.join(", ")}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Department signals</p>
            {deptPatterns.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No department-level pattern in the current data.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {deptPatterns.map((p) => (
                  <li key={p.department} className="rounded-lg border border-amber-100 bg-amber-50/60 p-3">
                    <p className="text-sm font-semibold text-slate-800">{p.department}</p>
                    <p className="text-xs text-amber-700">
                      {p.overdueTasks} overdue onboarding tasks across {p.hires} hires
                      {p.avgCheckIn != null ? ` · avg check-in ${p.avgCheckIn}/5` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <div>
            <h2 className="font-semibold">On track</h2>
            <p className="text-xs text-slate-500">
              {onTrack} active hire{onTrack === 1 ? "" : "s"}
            </p>
          </div>
          <Link href="/hires" className="text-xs font-medium text-sky-700 hover:underline">
            All hires →
          </Link>
        </header>
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-5 py-2.5">Hire</th>
              <th className="px-5 py-2.5">Manager</th>
              <th className="px-5 py-2.5 text-center">Day</th>
              <th className="px-5 py-2.5 text-right">Next check-in</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {onTrackHires.map((h) => (
              <tr key={h.id}>
                <td className="px-5 py-2.5">
                  <Link href={`/hires/${h.id}`} className="font-medium text-sky-700 hover:underline">
                    {h.name}
                  </Link>
                  <span className="ml-2 text-xs text-slate-500">{h.role}</span>
                </td>
                <td className="px-5 py-2.5 text-slate-600">{h.managerName}</td>
                <td className="px-5 py-2.5 text-center text-slate-600">{daysOnBoard(h.startDate)}</td>
                <td className="px-5 py-2.5 text-right text-xs text-slate-500">
                  {fmtShortDate(h.checkIns.find((c) => !c.completed)?.scheduledDate ?? h.startDate)}
                </td>
              </tr>
            ))}
            {onTrackHires.length === 0 && (
              <tr>
                <td colSpan={4} className="px-5 py-6 text-sm text-slate-500">
                  Every active hire is flagged right now.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
