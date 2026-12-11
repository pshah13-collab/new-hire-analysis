"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { ActionStatus } from "@prisma/client";
import { fmtDate, daysUntil } from "@/lib/format";

export type ActionRow = {
  id: string;
  title: string;
  detail: string | null;
  owner: string | null;
  dueDate: Date | string | null;
  status: ActionStatus;
  source: string; // "AI" | "HR"
  completedAt: Date | string | null;
};

const statusStyles: Record<ActionStatus, string> = {
  OPEN: "bg-slate-100 text-slate-600",
  IN_PROGRESS: "bg-sky-100 text-sky-700",
  DONE: "bg-emerald-100 text-emerald-700",
  DISMISSED: "bg-slate-100 text-slate-400 line-through",
};

const statusLabels: Record<ActionStatus, string> = {
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  DONE: "Done",
  DISMISSED: "Dismissed",
};

export default function ActionPlanCard({ hireId, actions }: { hireId: string; actions: ActionRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [owner, setOwner] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);

  const open = actions.filter((a) => a.status === "OPEN" || a.status === "IN_PROGRESS").length;
  const done = actions.filter((a) => a.status === "DONE").length;
  const overdue = actions.filter(
    (a) => a.status !== "DONE" && a.status !== "DISMISSED" && a.dueDate && daysUntil(a.dueDate) < 0
  ).length;

  async function setStatus(id: string, status: ActionStatus) {
    setBusy(true);
    await fetch(`/api/actions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    setBusy(false);
    router.refresh();
  }

  async function remove(id: string) {
    if (!window.confirm("Remove this action from the plan?")) return;
    setBusy(true);
    await fetch(`/api/actions/${id}`, { method: "DELETE" });
    setBusy(false);
    router.refresh();
  }

  async function addAction(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    setBusy(true);
    const res = await fetch(`/api/hires/${hireId}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        detail: detail || undefined,
        owner: owner || undefined,
        dueDate: dueDate || undefined,
      }),
    });
    setBusy(false);
    if (res.ok) {
      setTitle("");
      setDetail("");
      setOwner("");
      setDueDate("");
      setShowAdd(false);
      router.refresh();
    } else {
      setError("Could not add the action.");
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-semibold">Action plan</h2>
          <p className="text-xs text-slate-500">
            {actions.length === 0
              ? "Generate the risk summary for suggested follow-ups."
              : `${done} of ${actions.length} done${open > 0 ? ` · ${open} open` : ""}${overdue > 0 ? ` · ${overdue} overdue` : ""}`}
          </p>
        </div>
        <button
          onClick={() => setShowAdd((s) => !s)}
          className="rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {showAdd ? "Close" : "+ Add action"}
        </button>
      </header>

      {showAdd && (
        <form onSubmit={addAction} className="grid gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
          <input
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100"
            placeholder="Action title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100"
            placeholder="Notes (optional)"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
          />
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Owner</label>
              <input
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                placeholder="HR, Manager, or a name"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Due date</label>
              <input
                type="date"
                className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              Add action
            </button>
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </form>
      )}

      <ul className="divide-y divide-slate-100">
        {actions.length === 0 && (
          <li className="px-5 py-6 text-sm text-slate-500">
            No follow-up actions yet.
          </li>
        )}
        {actions.map((a) => {
          const late =
            a.status !== "DONE" &&
            a.status !== "DISMISSED" &&
            a.dueDate != null &&
            daysUntil(a.dueDate) < 0;
          return (
            <li key={a.id} className={`px-5 py-3 ${a.status === "DONE" ? "bg-slate-50/60" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={`text-sm font-medium ${a.status === "DONE" || a.status === "DISMISSED" ? "text-slate-400" : "text-slate-800"}`}>
                      {a.title}
                    </p>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusStyles[a.status]}`}>
                      {statusLabels[a.status]}
                    </span>
                    {a.source === "AI" && (
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                        AI suggestion
                      </span>
                    )}
                  </div>
                  {a.detail && <p className="mt-0.5 text-xs text-slate-500">{a.detail}</p>}
                  <p className="mt-1 text-xs text-slate-400">
                    {a.owner && <span>Owner: {a.owner} · </span>}
                    {a.dueDate && (
                      <span className={late ? "font-semibold text-red-500" : ""}>
                        Due {fmtDate(a.dueDate)}
                        {late ? " (overdue)" : ""}
                      </span>
                    )}
                    {a.status === "DONE" && a.completedAt && <span>Completed {fmtDate(a.completedAt)}</span>}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  {a.status !== "DONE" && a.status !== "DISMISSED" && (
                    <>
                      {a.status === "OPEN" && (
                        <button
                          onClick={() => setStatus(a.id, "IN_PROGRESS")}
                          disabled={busy}
                          className="rounded-md border border-sky-200 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-50 disabled:opacity-50"
                        >
                          Start
                        </button>
                      )}
                      <button
                        onClick={() => setStatus(a.id, "DONE")}
                        disabled={busy}
                        className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Mark done
                      </button>
                      <button
                        onClick={() => setStatus(a.id, "DISMISSED")}
                        disabled={busy}
                        className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                  {a.status === "DONE" && (
                    <button
                      onClick={() => setStatus(a.id, "OPEN")}
                      disabled={busy}
                      className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Reopen
                    </button>
                  )}
                  <button
                    onClick={() => remove(a.id)}
                    disabled={busy}
                    title="Remove action"
                    className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-500"
                  >
                    <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                      <path d="M6.3 6.3a1 1 0 0 1 1.4 0L10 8.6l2.3-2.3a1 1 0 1 1 1.4 1.4L11.4 10l2.3 2.3a1 1 0 0 1-1.4 1.4L10 11.4l-2.3 2.3a1 1 0 0 1-1.4-1.4L8.6 10 6.3 7.7a1 1 0 0 1 0-1.4Z" />
                    </svg>
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
