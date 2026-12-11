import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/db";
import {
  assessOutcome,
  checkInAvg,
  leftBeforeDay90,
  outcomeSortRank,
  OUTCOME_LABELS,
  type OutcomeStatus,
} from "@/lib/outcome";
import { leftReasonLabel, LEFT_REASONS } from "@/lib/labels";
import { fmtDate, fmtShortDate, daysOnBoard } from "@/lib/format";
import { HireStatus } from "@prisma/client";

export default function ImpactPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-slate-200" />}>
      <ImpactContent />
    </Suspense>
  );
}

type Verdict = "positive" | "negative" | "neutral" | "insufficient" | "no-comparison";

const verdictStyles: Record<Verdict, { box: string; title: string }> = {
  positive: { box: "border-emerald-200 bg-emerald-50", title: "text-emerald-800" },
  negative: { box: "border-red-200 bg-red-50", title: "text-red-800" },
  neutral: { box: "border-slate-200 bg-slate-50", title: "text-slate-800" },
  insufficient: { box: "border-amber-200 bg-amber-50", title: "text-amber-800" },
  "no-comparison": { box: "border-sky-200 bg-sky-50", title: "text-sky-800" },
};

const outcomeBadgeStyles: Record<OutcomeStatus, string> = {
  healthy: "bg-slate-100 text-slate-500",
  recovered: "bg-emerald-100 text-emerald-700",
  "self-recovered": "bg-emerald-50 text-emerald-600 border border-emerald-200",
  "not-improved": "bg-red-100 text-red-700",
  pending: "bg-sky-100 text-sky-700",
  unsupported: "bg-amber-100 text-amber-700",
  left: "bg-slate-200 text-slate-700",
};

function pct(part: number, whole: number): string {
  if (whole === 0) return "—";
  return `${Math.round((part / whole) * 100)}%`;
}

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold text-slate-800">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

async function ImpactContent() {
  const hires = await db.newHire.findMany({
    include: {
      tasks: { orderBy: { dueDate: "asc" } },
      checkIns: { orderBy: { dayNumber: "asc" } },
      actions: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { startDate: "asc" },
  });

  const flagged = hires
    .map((h) => ({ hire: h, o: assessOutcome(h) }))
    .filter((x) => x.o.flagged)
    .sort((a, b) => outcomeSortRank(a.o.outcome) - outcomeSortRank(b.o.outcome));

  const groupDone = flagged.filter((x) => x.o.followUp === "done");
  const groupNone = flagged.filter((x) => x.o.followUp === "none");

  // Stayed vs left per comparison group. "Left" means left BEFORE day 90 —
  // someone who recovered and left after finishing the program is not an
  // onboarding failure. "Still here" is today's truth, even for hires
  // still mid-program.
  const stayed = (group: typeof flagged) => group.filter((x) => !leftBeforeDay90(x.hire)).length;
  const doneStayed = stayed(groupDone);
  const noneStayed = stayed(groupNone);
  const doneLeft = groupDone.filter((x) => leftBeforeDay90(x.hire)).length;
  const noneLeft = groupNone.filter((x) => leftBeforeDay90(x.hire)).length;

  // Known outcomes exclude "pending"/"unsupported" (we can't judge yet).
  const doneKnown = groupDone.filter(
    (x) => x.o.outcome === "recovered" || x.o.outcome === "not-improved" || x.o.outcome === "left"
  );
  const doneRecovered = groupDone.filter((x) => x.o.outcome === "recovered").length;

  const noneKnown = groupNone.filter(
    (x) => x.o.outcome === "self-recovered" || x.o.outcome === "left"
  );
  const noneRecovered = groupNone.filter((x) => x.o.outcome === "self-recovered").length;

  const savedRateDone = doneKnown.length > 0 ? doneRecovered / doneKnown.length : null;
  const savedRateNone = noneKnown.length > 0 ? noneRecovered / noneKnown.length : null;

  let verdict: Verdict;
  let verdictText: string;
  if (flagged.length === 0) {
    verdict = "insufficient";
    verdictText =
      "No hire has triggered a warning sign yet, so there is nothing to evaluate. The report fills in automatically as check-ins and follow-ups happen.";
  } else if (doneKnown.length === 0 && noneKnown.length === 0) {
    verdict = "insufficient";
    verdictText =
      "Flagged hires exist, but none has reached the next checkpoint after their warning sign yet. Recovery gets measured on the first completed check-in after the follow-up (e.g. day-60 feedback after a day-30 flag).";
  } else if (doneKnown.length === 0) {
    verdict = "insufficient";
    verdictText =
      "No flagged hire has completed a follow-up cycle yet, so follow-up effectiveness can't be judged. Hires without any follow-up are tracked as the comparison group.";
  } else if (noneKnown.length === 0) {
    verdict = "no-comparison";
    verdictText = `Every flagged hire with a known outcome received a completed follow-up, and ${pct(doneRecovered, doneKnown.length)} of them recovered at the next checkpoint. There is no unsupported comparison group yet, so the impact of following up can't be isolated.`;
  } else {
    const a = savedRateDone ?? 0;
    const b = savedRateNone ?? 0;
    if (a > b) {
      verdict = "positive";
      verdictText = `Follow-ups are working so far: ${pct(doneRecovered, doneKnown.length)} of flagged hires with a completed follow-up recovered at their next check-in, vs ${pct(noneRecovered, noneKnown.length)} without any follow-up. ${doneStayed} of ${groupDone.length} are still here with a follow-up vs ${noneStayed} of ${groupNone.length} without (${doneLeft} vs ${noneLeft} left before day 90).`;
    } else if (a === b) {
      verdict = "neutral";
      verdictText = `No measurable difference yet: ${pct(doneRecovered, doneKnown.length)} of supported hires recovered vs ${pct(noneRecovered, noneKnown.length)} unsupported. ${doneStayed} of ${groupDone.length} still here with a follow-up vs ${noneStayed} of ${groupNone.length} without.`;
    } else {
      verdict = "negative";
      verdictText = `Supported hires recovered less often than unsupported ones so far (${pct(doneRecovered, doneKnown.length)} vs ${pct(noneRecovered, noneKnown.length)}). Worth reviewing the quality of the follow-ups before scaling the process.`;
    }
  }

  // Per-dimension score recovery among followed-up hires that have both a
  // low point and a later check-in.
  const dims = [
    { key: "managerScore" as const, label: "Manager support" },
    { key: "teamScore" as const, label: "Teammates" },
    { key: "environmentScore" as const, label: "Work environment" },
  ];
  const recovery = dims.map(({ key, label }) => {
    const pairs: { before: number; after: number }[] = [];
    for (const { o } of groupDone) {
      if (!o.firstLow || !o.latest || o.latest.dayNumber <= o.firstLow.dayNumber) continue;
      const before = o.firstLow[key];
      const after = o.latest[key];
      if (before != null && after != null) pairs.push({ before, after });
    }
    const avg = (arr: number[]) =>
      arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null;
    return {
      label,
      n: pairs.length,
      before: avg(pairs.map((p) => p.before)),
      after: avg(pairs.map((p) => p.after)),
    };
  });
  const anyRecoveryData = recovery.some((r) => r.n > 0);

  // Why people left — from the departure reasons HR records at offboarding.
  const leftHires = hires.filter((h) => h.status === HireStatus.LEFT);  const reasonCounts = LEFT_REASONS.map((r) => ({
    ...r,
    count: leftHires.filter((h) => h.leftReason === r.value).length,
  }));
  const unrecorded = leftHires.filter((h) => !h.leftReason).length;

  // 90-day retention: of every hire whose first 90 days are decided
  // (they reached day 90, or left before it), how many were still here?
  const dayMs = 24 * 60 * 60 * 1000;
  const measurable90 = hires.filter(
    (h) => h.status === HireStatus.LEFT || daysOnBoard(h.startDate) >= 90
  );
  const stayed90 = measurable90.filter(
    (h) =>
      h.status !== HireStatus.LEFT ||
      (h.leftDate != null && new Date(h.leftDate).getTime() >= new Date(h.startDate).getTime() + 90 * dayMs)
  ).length;
  const retention90 = measurable90.length > 0 ? Math.round((stayed90 / measurable90.length) * 100) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Impact</h1>
        <p className="text-sm text-slate-500">Does following up on warning signs actually help?</p>
      </div>

      {(() => {
        const s = verdictStyles[verdict];
        return (
          <div className={`rounded-xl border p-5 shadow-sm ${s.box}`}>
            <p className={`text-sm font-bold ${s.title}`}>
              {verdict === "positive" && "Verdict: the follow-up process is working"}
              {verdict === "negative" && "Verdict: follow-ups are not landing yet"}
              {verdict === "neutral" && "Verdict: no measurable difference yet"}
              {verdict === "insufficient" && "Verdict: not enough data yet"}
              {verdict === "no-comparison" && "Verdict: promising, but no comparison group yet"}
            </p>
            <p className={`mt-1 text-sm ${s.title} opacity-90`}>{verdictText}</p>
            <p className="mt-2 text-xs opacity-60">
              {flagged.length} flagged hire{flagged.length === 1 ? "" : "s"} · directional until 20+
              completed outcomes
            </p>
          </div>
        );
      })()}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="90-day retention"
          value={retention90 == null ? "—" : `${retention90}%`}
          sub={`${stayed90} of ${measurable90.length} measurable${measurable90.length < 10 ? " · small sample" : ""}`}
        />
        <StatCard label="Flagged hires" value={String(flagged.length)} />
        <StatCard
          label="Follow-ups completed"
          value={String(groupDone.length)}
          sub={`${groupNone.length} with none · ${flagged.length - groupDone.length - groupNone.length} in progress`}
        />
        <StatCard
          label="Recovered with follow-up"
          value={pct(doneRecovered, doneKnown.length)}
          sub={`${doneRecovered} of ${doneKnown.length} known`}
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <header className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold">The comparison leadership asked for</h2>
          </header>
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-2.5">Flagged hires</th>
                <th className="px-5 py-2.5 text-center">Flagged</th>
                <th className="px-5 py-2.5 text-center">Still here</th>
                <th className="px-5 py-2.5 text-center">Left before day 90</th>
                <th className="px-5 py-2.5 text-center">Recovered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-5 py-3 font-medium text-slate-700">Got follow-up actions (completed)</td>
                <td className="px-5 py-3 text-center">{groupDone.length}</td>
                <td className="px-5 py-3 text-center font-semibold text-emerald-700">{doneStayed}</td>
                <td className="px-5 py-3 text-center font-semibold text-red-700">{doneLeft}</td>
                <td className="px-5 py-3 text-center">
                  {doneRecovered} of {doneKnown.length} known
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-medium text-slate-700">Got no follow-up actions</td>
                <td className="px-5 py-3 text-center">{groupNone.length}</td>
                <td className="px-5 py-3 text-center font-semibold text-emerald-700">{noneStayed}</td>
                <td className="px-5 py-3 text-center font-semibold text-red-700">{noneLeft}</td>
                <td className="px-5 py-3 text-center">
                  {noneRecovered} of {noneKnown.length} known
                </td>
              </tr>
            </tbody>
          </table>
          {doneKnown.length + noneKnown.length < 20 && (
            <p className="mx-5 mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Small sample — {doneKnown.length + noneKnown.length} of {flagged.length} flagged hires
              have a known outcome so far.
            </p>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
          <header className="border-b border-slate-100 px-5 py-4">
            <h2 className="font-semibold">Did the feedback change anything?</h2>
          </header>
          <div className="px-5 py-4">
            {anyRecoveryData ? (
              <ul className="space-y-3">
                {recovery.map(
                  (r) =>
                    r.n > 0 && (
                      <li key={r.label} className="flex items-center justify-between gap-3">
                        <span className="text-sm text-slate-600">{r.label}</span>
                        <span className="flex items-center gap-2 text-sm font-semibold">
                          <span className="rounded-md bg-red-50 px-2 py-0.5 text-red-700">{r.before}/5</span>
                          <span className="text-slate-400">→</span>
                          <span
                            className={`rounded-md px-2 py-0.5 ${
                              (r.after ?? 0) > (r.before ?? 0)
                                ? "bg-emerald-50 text-emerald-700"
                                : (r.after ?? 0) === (r.before ?? 0)
                                  ? "bg-slate-50 text-slate-600"
                                  : "bg-red-50 text-red-700"
                            }`}
                          >
                            {r.after}/5
                          </span>
                          <span className="text-xs font-normal text-slate-400">({r.n} hire{r.n === 1 ? "" : "s"})</span>
                        </span>
                      </li>
                    )
                )}
              </ul>
            ) : (
              <p className="py-4 text-sm text-slate-500">
                No hire has both a recorded warning sign and a later check-in yet. This fills in as
                30 → 60 → 90 day checkpoints complete.
              </p>
            )}
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold">Why people left</h2>
        </header>
        <div className="px-5 py-4">
          {leftHires.length === 0 ? (
            <p className="text-sm text-slate-500">No departures recorded yet.</p>
          ) : (
            <ul className="space-y-3">
              {(() => {
                const maxCount = Math.max(...reasonCounts.map((x) => x.count));
                return reasonCounts
                  .filter((r) => r.count > 0)
                  .sort((a, b) => b.count - a.count)
                  .map((r) => (
                    <li key={r.value} title={r.description}>
                      <div className="flex items-baseline justify-between text-sm">
                        <span className="font-medium text-slate-700">{r.label}</span>
                        <span className="text-slate-500">
                          <span className="font-semibold text-slate-800">{r.count}</span> ·{" "}
                          {pct(r.count, leftHires.length)}
                        </span>
                      </div>
                      <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-2.5 rounded-full bg-rose-400"
                          style={{ width: `${Math.max((r.count / maxCount) * 100, 6)}%` }}
                        />
                      </div>
                    </li>
                  ));
              })()}
              {unrecorded > 0 && (
                <li>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-medium text-slate-400">Not recorded</span>
                    <span className="text-slate-400">{unrecorded}</span>
                  </div>
                  <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-50">
                    <div className="h-2.5 w-1.5 rounded-full bg-slate-200" />
                  </div>
                </li>
              )}
            </ul>
          )}
          {leftHires.length > 0 && leftHires.length < 15 && (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Small sample — only {leftHires.length} departure{leftHires.length === 1 ? "" : "s"} so far.
            </p>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-100 px-5 py-4">
          <h2 className="font-semibold">Flagged hires, one by one</h2>
        </header>
        <ul className="divide-y divide-slate-100">
          {flagged.length === 0 && (
            <li className="px-5 py-6 text-sm text-slate-500">No flagged hires yet.</li>
          )}
          {flagged.map(({ hire, o }) => (
            <li key={hire.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/hires/${hire.id}`} className="text-sm font-medium text-sky-700 hover:underline">
                    {hire.name}
                  </Link>
                  <span className="text-xs text-slate-500">
                    {hire.role} · day {daysOnBoard(hire.startDate)}
                    {hire.status === HireStatus.LEFT && hire.leftDate
                      ? ` · left ${fmtDate(hire.leftDate)} (${leftReasonLabel(hire.leftReason)})`
                      : ""}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Warning sign:{" "}
                  {o.flagDay != null ? `day ${o.flagDay} check-in scores` : "2+ overdue tasks"}
                  {o.flagDay != null && o.flaggedByTasks ? " + 2+ overdue tasks" : ""}
                </p>
                {hire.status === HireStatus.LEFT && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {hire.actions.length > 0
                      ? `${hire.actions.length} follow-up${hire.actions.length === 1 ? "" : "s"} attempted before they left`
                      : "No follow-ups attempted before they left"}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {hire.checkIns
                  .filter((c) => c.completed)
                  .map((c) => {
                    const avg = checkInAvg(c);
                    const color =
                      avg == null
                        ? "bg-slate-100 text-slate-400"
                        : avg <= 2
                          ? "bg-red-100 text-red-700"
                          : avg <= 3
                            ? "bg-amber-100 text-amber-700"
                            : "bg-emerald-100 text-emerald-700";
                    return (
                      <span key={c.id} className={`rounded-md px-2 py-0.5 text-xs font-semibold ${color}`}>
                        D{c.dayNumber}: {avg?.toFixed(1)}
                      </span>
                    );
                  })}
                {(() => {
                  const next = hire.checkIns.find((c) => !c.completed);
                  return next ? (
                    <span className="rounded-md bg-slate-50 px-2 py-0.5 text-xs text-slate-400">
                      D{next.dayNumber} {fmtShortDate(next.scheduledDate)}
                    </span>
                  ) : null;
                })()}
                <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${outcomeBadgeStyles[o.outcome]}`}>
                  {OUTCOME_LABELS[o.outcome]}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
