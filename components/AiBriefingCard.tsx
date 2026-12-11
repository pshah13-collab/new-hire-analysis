"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { RecommendedAction, RiskLevel } from "@/lib/ai/types";
import { riskLevelFor } from "@/lib/ai/briefing";
import { addDays } from "@/lib/onboarding";
import { fmtDate } from "@/lib/format";

export type BriefingRow = {
  level: RiskLevel;
  summary: string;
  concerns: string[];
  positives: string[];
  recommendedActions: RecommendedAction[];
  source: string;
};

const levelStyles: Record<RiskLevel, { pill: string; dot: string }> = {
  low: { pill: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  medium: { pill: "bg-amber-100 text-amber-800", dot: "bg-amber-500" },
  high: { pill: "bg-red-100 text-red-800", dot: "bg-red-500" },
};

const levelLabels: Record<RiskLevel, { name: string; hint: string }> = {
  low: { name: "Low", hint: "Signals are healthy — keep the regular check-in cadence." },
  medium: { name: "Medium", hint: "Needs attention — some warning signs. A short conversation now is much cheaper than a resignation later." },
  high: { name: "High", hint: "Act this week — several warning signs line up. Treat this as an active retention risk." },
};

export default function AiBriefingCard({
  hireId,
  briefing,
}: {
  hireId: string;
  briefing: BriefingRow | null;
}) {
  const router = useRouter();
  const [data, setData] = useState<BriefingRow | null>(briefing);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());

  async function generate() {
    setGenerating(true);
    setError(null);
    const res = await fetch(`/api/hires/${hireId}/briefing`, { method: "POST" });
    setGenerating(false);
    if (res.ok) {
      const row = (await res.json()) as {
        flightRisk: number;
        summary: string;
        concerns: unknown;
        positives: unknown;
        recommendedActions: unknown;
        source: string;
      };
      setData({
        level: riskLevelFor(row.flightRisk),
        summary: row.summary,
        concerns: Array.isArray(row.concerns) ? (row.concerns as string[]) : [],
        positives: Array.isArray(row.positives) ? (row.positives as string[]) : [],
        recommendedActions: Array.isArray(row.recommendedActions)
          ? (row.recommendedActions as RecommendedAction[])
          : [],
        source: row.source,
      });
      router.refresh();
    } else {
      setError("Could not generate the summary. Please try again.");
    }
  }

  async function addToPlan(action: RecommendedAction) {
    if (added.has(action.title)) return;
    setAdded((s) => new Set(s).add(action.title));
    await fetch(`/api/hires/${hireId}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: action.title,
        detail: action.detail,
        owner: action.owner,
        dueDate: addDays(new Date(), action.dueInDays).toISOString(),
        source: "AI",
      }),
    });
    router.refresh();
  }

  async function addAll(actions: RecommendedAction[]) {
    for (const action of actions) await addToPlan(action);
  }

  const style = data ? levelStyles[data.level] : null;
  const label = data ? levelLabels[data.level] : null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-semibold">Risk summary</h2>
          {data && (
            <p className="text-xs text-slate-500">{data.source.toLowerCase()}</p>
          )}
        </div>
        <button
          onClick={generate}
          disabled={generating}
          className={`rounded-md px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50 ${
            data ? "border border-slate-200 bg-white !text-slate-700 hover:bg-slate-50" : "bg-sky-600 hover:bg-sky-700"
          }`}
        >
          {generating ? "Analyzing..." : data ? "Regenerate" : "Generate summary"}
        </button>
      </header>

      {error && <div className="px-5 py-3 text-sm text-red-600">{error}</div>}

      {generating && !data && (
        <div className="space-y-3 px-5 py-5">
          <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
          <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
        </div>
      )}

      {data && style && label && (
        <div className="px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-bold ${style.pill}`}>
              <span className={`h-2 w-2 rounded-full ${style.dot}`} />
              {label.name}
            </span>
            <p className="text-sm text-slate-600">{label.hint}</p>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-700">{data.summary}</p>

          {data.concerns.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Concerns</p>
              <ul className="mt-1.5 space-y-1">
                {data.concerns.map((c) => (
                  <li key={c} className="flex items-start gap-2 text-sm text-red-700">
                    <span className="mt-0.5 text-red-400">▲</span>
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {data.positives.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Working well</p>
              <ul className="mt-1.5 space-y-1">
                {data.positives.map((p) => (
                  <li key={p} className="flex items-start gap-2 text-sm text-emerald-700">
                    <span className="mt-0.5 text-emerald-400">✓</span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {data.recommendedActions.length > 0 && (
            <div className="mt-5 rounded-lg border border-sky-100 bg-sky-50/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-800">Recommended follow-ups</p>
                <button
                  onClick={() => addAll(data.recommendedActions)}
                  disabled={data.recommendedActions.every((a) => added.has(a.title))}
                  className="rounded-md bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-40"
                >
                  Add all to action plan
                </button>
              </div>
              <ul className="mt-2 space-y-2.5">
                {data.recommendedActions.map((a) => (
                  <li key={a.title} className="rounded-md border border-sky-100 bg-white p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800">{a.title}</p>
                        {a.detail && <p className="mt-0.5 text-xs text-slate-500">{a.detail}</p>}
                        <p className="mt-1 text-xs text-slate-400">
                          Owner: {a.owner} · suggested due {fmtDate(addDays(new Date(), a.dueInDays))}
                        </p>
                      </div>
                      <button
                        onClick={() => addToPlan(a)}
                        disabled={added.has(a.title)}
                        className="shrink-0 rounded-md border border-sky-200 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-40"
                      >
                        {added.has(a.title) ? "Added ✓" : "Add to plan"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="mt-4 text-[11px] text-slate-400">
            {data.source.toLowerCase().includes("built-in")
              ? "Running on built-in analysis. Set AI_PROVIDER and an API key in .env to upgrade to an LLM."
              : `Generated by ${data.source}. The level is deterministic; the wording is AI-generated.`}
          </p>
        </div>
      )}
    </section>
  );
}
