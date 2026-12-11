"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ScorePill } from "@/components/Badges";
import { CHECKIN_QUESTIONS } from "@/lib/onboarding";
import { fmtDate, fmtShortDate, daysUntil } from "@/lib/format";
import type { CommentAnalysis } from "@/lib/ai/types";

export type CheckInItem = {
  id: string;
  dayNumber: number;
  scheduledDate: Date | string;
  completed: boolean;
  managerScore: number | null;
  teamScore: number | null;
  environmentScore: number | null;
  comments: string | null;
  completedAt: Date | string | null;
  aiAnalysis: CommentAnalysis | null;
};

const SCALE = [1, 2, 3, 4, 5];

const sentimentStyles: Record<string, string> = {
  negative: "bg-red-100 text-red-700",
  warning: "bg-amber-100 text-amber-700",
  neutral: "bg-slate-100 text-slate-600",
  positive: "bg-emerald-100 text-emerald-700",
};

function scoreColor(n: number) {
  if (n <= 2) return "border-red-300 bg-red-50 text-red-700";
  if (n === 3) return "border-amber-300 bg-amber-50 text-amber-700";
  return "border-emerald-300 bg-emerald-50 text-emerald-700";
}

function SentimentLine({ analysis }: { analysis: CommentAnalysis }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-violet-500">
        AI read
      </span>
      <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${sentimentStyles[analysis.label]}`}>
        {analysis.label} tone
      </span>
      {analysis.themes
        .filter((t) => t !== "other")
        .map((t) => (
          <span key={t} className="rounded-md bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">
            {t}
          </span>
        ))}
      {analysis.contradictory && (
        <span className="rounded-md bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
          ⚠ words read worse than the scores
        </span>
      )}
      <span className="text-xs text-slate-400">{analysis.note}</span>
    </div>
  );
}

function CheckInEditor({ item }: { item: CheckInItem }) {
  const router = useRouter();
  const [scores, setScores] = useState<Record<string, number | null>>({
    managerScore: item.managerScore,
    teamScore: item.teamScore,
    environmentScore: item.environmentScore,
  });
  const [comments, setComments] = useState(item.comments ?? "");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(completed: boolean) {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/checkins/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...scores, comments, completed }),
    });
    setSaving(false);
    if (res.ok) {
      setOpen(false);
      router.refresh();
    } else {
      const payload = await res.json().catch(() => null);
      setError(payload?.errors?.completed ?? payload?.error ?? "Could not save the check-in.");
    }
  }

  return (
    <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sky-700"
        >
          {item.managerScore == null && item.teamScore == null && item.environmentScore == null
            ? "Record check-in"
            : "Edit scores"}
        </button>
      ) : (
        <div className="grid gap-4">
          {CHECKIN_QUESTIONS.map((q) => (
            <div key={q.field}>
              <p className="mb-1.5 text-sm font-medium text-slate-700">{q.label}</p>
              <div className="flex gap-1.5">
                {SCALE.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setScores((s) => ({ ...s, [q.field]: n }))}
                    className={`h-8 w-9 rounded-md border text-sm font-semibold ${
                      scores[q.field] === n
                        ? scoreColor(n)
                        : "border-slate-200 bg-white text-slate-500 hover:border-slate-400"
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <span className="ml-2 self-center text-xs text-slate-400">1 = strong warning, 5 = great</span>
              </div>
            </div>
          ))}
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Notes from the conversation</label>
            <textarea
              rows={3}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Anything worth remembering about how the hire is doing..."
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100"
            />
            <p className="mt-1 text-xs text-slate-400">
              Comments are analyzed automatically — tone and themes feed the risk briefing.
            </p>
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={() => save(true)}
              disabled={saving}
              className="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              Complete check-in
            </button>
            <button
              onClick={() => save(false)}
              disabled={saving}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-white disabled:opacity-50"
            >
              Save as draft
            </button>
            <button
              onClick={() => setOpen(false)}
              className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-500 hover:bg-slate-100"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CheckInList({ checkIns }: { checkIns: CheckInItem[] }) {
  const done = checkIns.filter((c) => c.completed).length;

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold">Check-ins</h2>
        <p className="text-xs text-slate-500">
          {done} of {checkIns.length} completed
        </p>
      </header>
      <ul className="divide-y divide-slate-100">
        {checkIns.map((ci) => {
          const days = daysUntil(ci.scheduledDate);
          const status = ci.completed ? (
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
              Completed {ci.completedAt ? fmtShortDate(ci.completedAt) : ""}
            </span>
          ) : days < 0 ? (
            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
              Missed — was due {fmtShortDate(ci.scheduledDate)}
            </span>
          ) : days === 0 ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
              Due today
            </span>
          ) : (
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              Scheduled {fmtDate(ci.scheduledDate)}
            </span>
          );

          return (
            <li key={ci.id}>
              <div className="flex items-center justify-between px-5 py-4">
                <div>
                  <p className="text-sm font-semibold text-slate-800">Day {ci.dayNumber} check-in</p>
                  <p className="text-xs text-slate-500">Target date: {fmtDate(ci.scheduledDate)}</p>
                </div>
                {status}
              </div>
              {ci.completed ? (
                <div className="border-t border-slate-100 px-5 py-3">
                  <div className="flex flex-wrap gap-2">
                    {ci.managerScore != null && <ScorePill score={ci.managerScore} label="Manager" />}
                    {ci.teamScore != null && <ScorePill score={ci.teamScore} label="Teammates" />}
                    {ci.environmentScore != null && <ScorePill score={ci.environmentScore} label="Environment" />}
                  </div>
                  {ci.comments && (
                    <blockquote className="mt-2 border-l-2 border-slate-200 pl-3 text-sm italic text-slate-600">
                      &ldquo;{ci.comments}&rdquo;
                    </blockquote>
                  )}
                  {ci.aiAnalysis && <SentimentLine analysis={ci.aiAnalysis} />}
                  <div className="mt-3">
                    <CheckInEditor item={ci} />
                  </div>
                </div>
              ) : (
                <CheckInEditor item={ci} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
