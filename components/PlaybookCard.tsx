"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Play } from "@/lib/playbook";
import { addDays } from "@/lib/onboarding";

// One-click interventions matched to the hire's signals. Running a play
// adds it to the action plan (the existing one) — no new workflow.
export default function PlaybookCard({
  hireId,
  plays,
  activeTitles,
}: {
  hireId: string;
  plays: Play[];
  activeTitles: string[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());

  async function run(play: Play) {
    if (added.has(play.id)) return;
    setBusy(play.id);
    setError(null);
    const res = await fetch(`/api/hires/${hireId}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: play.title,
        detail: play.detail,
        owner: play.owner,
        dueDate: addDays(new Date(), play.dueInDays).toISOString(),
        source: "HR",
      }),
    });
    setBusy(null);
    if (res.ok) {
      setAdded((s) => new Set(s).add(play.id));
      router.refresh();
    } else {
      setError("Could not add the play to the action plan. Please try again.");
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold">Suggested plays</h2>
        <p className="text-xs text-slate-500">
          Matched to this hire&apos;s signals — one click adds it to the action plan.
        </p>
      </header>

      {error && <div className="px-5 py-3 text-sm text-red-600">{error}</div>}

      <ul className="divide-y divide-slate-100">
        {plays.map((play) => {
          const inPlan = added.has(play.id) || activeTitles.includes(play.title);
          return (
            <li key={play.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800">{play.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{play.detail}</p>
                <p className="mt-1 text-xs text-slate-400">
                  Owner: {play.owner} · suggested due in {play.dueInDays} day
                  {play.dueInDays === 1 ? "" : "s"}
                </p>
              </div>
              <button
                onClick={() => run(play)}
                disabled={inPlan || busy === play.id}
                className="shrink-0 rounded-md bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-40"
              >
                {inPlan ? "In plan ✓" : busy === play.id ? "Adding..." : "Run this play"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
