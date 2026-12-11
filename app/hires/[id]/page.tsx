import { notFound } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import { assessRisk } from "@/lib/risk";
import { RiskBadge, StatusBadge, PriorityBadge } from "@/components/Badges";
import { fmtDate, daysOnBoard } from "@/lib/format";
import HireForm from "@/components/HireForm";
import DeleteHireButton from "@/components/DeleteHireButton";
import TaskList from "@/components/TaskList";
import CheckInList from "@/components/CheckInList";
import AiBriefingCard from "@/components/AiBriefingCard";
import ActionPlanCard from "@/components/ActionPlanCard";
import PlaybookCard from "@/components/PlaybookCard";
import { parseStoredAnalysis } from "@/lib/ai/analysis";
import { riskLevelFor } from "@/lib/ai/briefing";
import { matchPlays } from "@/lib/playbook";
import { quietDepartures } from "@/lib/ai/patterns";
import { checkInAverage } from "@/lib/risk";
import { leftReasonLabel } from "@/lib/labels";
import type { RecommendedAction } from "@/lib/ai/types";

export default function HireDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-slate-200" />}>
      <HireDetailContent params={params} />
    </Suspense>
  );
}

async function HireDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const hire = await db.newHire.findUnique({
    where: { id },
    include: {
      tasks: { orderBy: { dueDate: "asc" } },
      checkIns: { orderBy: { dayNumber: "asc" } },
      actions: { orderBy: { createdAt: "asc" } },
      briefing: true,
    },
  });

  if (!hire) notFound();

  // Indirect signal: earlier hires left this same manager's team in their
  // first 90 days despite healthy feedback — worth knowing before the
  // numbers here turn bad.
  const managerLeftHires = hire.status === "ACTIVE"
    ? await db.newHire.findMany({
        where: { managerName: hire.managerName, status: "LEFT" },
        include: {
          checkIns: { orderBy: { dayNumber: "asc" } },
          tasks: { orderBy: { dueDate: "asc" } },
        },
      })
    : [];
  const managerQuietDepartures = quietDepartures(managerLeftHires);

  const risk = assessRisk(hire);
  const activeRisk = risk.atRisk && hire.status === "ACTIVE";
  const daysIn = daysOnBoard(hire.startDate);
  const doneTasks = hire.tasks.filter((t) => t.completed).length;
  const overdueCount = hire.tasks.filter(
    (t) => !t.completed && new Date(t.dueDate) < new Date()
  ).length;
  const doneCheckIns = hire.checkIns.filter((c) => c.completed).length;
  const nextCheckIn = hire.checkIns.find((c) => !c.completed);
  const openActions = hire.actions.filter(
    (a) => a.status === "OPEN" || a.status === "IN_PROGRESS"
  ).length;

  // Playbook: match curated plays to the current signals (active hires
  // only — departed hires keep their history as-is).
  const completedSorted = hire.checkIns
    .filter((c) => c.completed)
    .sort((a, b) => a.dayNumber - b.dayNumber);
  const latestDone = completedSorted[completedSorted.length - 1] ?? null;
  const firstDone = completedSorted[0] ?? null;
  const declining =
    firstDone != null &&
    latestDone != null &&
    (checkInAverage(latestDone) ?? 0) - (checkInAverage(firstDone) ?? 0) <= -1;
  const plays =
    hire.status === "ACTIVE"
      ? matchPlays({
          highStake: hire.highStake,
          latestScores: latestDone
            ? {
                managerScore: latestDone.managerScore,
                teamScore: latestDone.teamScore,
                environmentScore: latestDone.environmentScore,
              }
            : null,
          missedCheckIns: hire.checkIns.filter(
            (c) => !c.completed && new Date(c.scheduledDate) < new Date()
          ).length,
          overdueTasks: overdueCount,
          declining,
        })
      : [];

  const briefingRow = hire.briefing
    ? {
        level: riskLevelFor(hire.briefing.flightRisk),
        summary: hire.briefing.summary,
        concerns: Array.isArray(hire.briefing.concerns)
          ? (hire.briefing.concerns as string[])
          : [],
        positives: Array.isArray(hire.briefing.positives)
          ? (hire.briefing.positives as string[])
          : [],
        recommendedActions: Array.isArray(hire.briefing.recommendedActions)
          ? (hire.briefing.recommendedActions as RecommendedAction[])
          : [],
        source: hire.briefing.source,
      }
    : null;

  return (
    <div className="space-y-6">
      <Link href="/hires" className="inline-block text-sm text-slate-500 hover:text-slate-700">
        ← All new hires
      </Link>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{hire.name}</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {hire.role} · {hire.department} · manager {hire.managerName}
            </p>
            <p className="text-sm text-slate-500">
              Started {fmtDate(hire.startDate)} (day {daysIn}) · {hire.email}
            </p>
            {hire.status === "LEFT" && (
              <p className="text-sm font-medium text-slate-600">
                Left{" "}
                {hire.leftDate ? fmtDate(hire.leftDate) : "— date not recorded"} ·{" "}
                {leftReasonLabel(hire.leftReason)}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={hire.status} />
            <PriorityBadge highStake={hire.highStake} />
            <RiskBadge atRisk={activeRisk} />
            <DeleteHireButton hireId={hire.id} hireName={hire.name} />
          </div>
        </div>

        {activeRisk ? (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-semibold text-red-700">
              Warning signs — this hire may not make it past 90 days:
            </p>
            <ul className="mt-1 list-inside list-disc text-sm text-red-600">
              {risk.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-red-500">
              {openActions > 0
                ? `${openActions} follow-up action${openActions === 1 ? "" : "s"} in the plan below`
                : "Run a suggested play below, or generate the risk summary for the full picture."}
            </p>
          </div>
        ) : hire.status === "ACTIVE" ? (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
            On track — no warning signs.
            {nextCheckIn && (
              <>
                {" "}
                Next check-in: day {nextCheckIn.dayNumber}, target {fmtDate(nextCheckIn.scheduledDate)}.
              </>
            )}
          </div>
        ) : null}

        {managerQuietDepartures.length > 0 && hire.status === "ACTIVE" && (
          <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            Manager history: {managerQuietDepartures.length} earlier hire
            {managerQuietDepartures.length === 1 ? "" : "s"} left this team within their first 90 days
            despite healthy check-in scores. Keep this placement on the radar even when the numbers look fine.
          </div>
        )}

        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tasks done</dt>
            <dd className="text-lg font-bold text-slate-800">
              {doneTasks}/{hire.tasks.length}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Check-ins done</dt>
            <dd className="text-lg font-bold text-slate-800">
              {doneCheckIns}/{hire.checkIns.length}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Overdue tasks</dt>
            <dd className={`text-lg font-bold ${overdueCount > 0 ? "text-red-600" : "text-slate-800"}`}>
              {overdueCount}
            </dd>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Open actions</dt>
            <dd className={`text-lg font-bold ${openActions > 0 ? "text-sky-600" : "text-slate-800"}`}>
              {openActions}
            </dd>
          </div>
        </dl>
      </section>

      <AiBriefingCard hireId={hire.id} briefing={briefingRow} />

      {plays.length > 0 && (
        <PlaybookCard
          hireId={hire.id}
          plays={plays}
          activeTitles={hire.actions.map((a) => a.title)}
        />
      )}

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <TaskList hireId={hire.id} tasks={hire.tasks} />
        <CheckInList
          checkIns={hire.checkIns.map((c) => ({
            ...c,
            aiAnalysis: parseStoredAnalysis(c.aiAnalysis),
          }))}
        />
      </div>

      <ActionPlanCard hireId={hire.id} actions={hire.actions} />

      <details className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <summary className="cursor-pointer px-5 py-4 font-semibold hover:bg-slate-50">
          Edit profile
        </summary>
        <div className="border-t border-slate-100 px-5 py-4">
          <HireForm mode="edit" hire={hire} />
        </div>
      </details>
    </div>
  );
}
