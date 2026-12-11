"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DuePill } from "@/components/Badges";
import { fmtDate, daysUntil } from "@/lib/format";

export type TaskItem = {
  id: string;
  title: string;
  description: string | null;
  dueDate: Date | string;
  completed: boolean;
  completedAt: Date | string | null;
  autoCompleted: boolean;
};

const input =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100";

export default function TaskList({ hireId, tasks }: { hireId: string; tasks: TaskItem[] }) {
  const router = useRouter();
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const done = tasks.filter((t) => t.completed).length;

  async function toggleTask(task: TaskItem) {
    setBusy(true);
    await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed: !task.completed }),
    });
    setBusy(false);
    router.refresh();
  }

  async function removeTask(task: TaskItem) {
    if (!window.confirm(`Remove task "${task.title}"?`)) return;
    setBusy(true);
    await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    setBusy(false);
    router.refresh();
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !dueDate) {
      setError("Title and due date are required.");
      return;
    }
    setBusy(true);
    const res = await fetch(`/api/hires/${hireId}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, description, dueDate }),
    });
    setBusy(false);
    if (res.ok) {
      setTitle("");
      setDescription("");
      setDueDate("");
      setShowAdd(false);
      router.refresh();
    } else {
      const payload = await res.json().catch(() => null);
      setError(payload?.errors?.title ?? payload?.errors?.dueDate ?? "Could not add task.");
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="font-semibold">Onboarding tasks</h2>
          <p className="text-xs text-slate-500">
            {done} of {tasks.length} done
          </p>
        </div>
        <button
          onClick={() => setShowAdd((s) => !s)}
          className="rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {showAdd ? "Close" : "+ Add task"}
        </button>
      </header>

      {showAdd && (
        <form onSubmit={addTask} className="grid gap-3 border-b border-slate-100 bg-slate-50 px-5 py-4">
          <input className={input} placeholder="Task title" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input
            className={input}
            placeholder="Notes (optional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="flex items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">Due date</label>
              <input type="date" className={input} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              Add task
            </button>
          </div>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </form>
      )}

      <ul className="divide-y divide-slate-100">
        {tasks.length === 0 && (
          <li className="px-5 py-6 text-sm text-slate-500">No tasks yet. Add the first one.</li>
        )}
        {tasks.map((task) => {
          const overdue = !task.completed && daysUntil(task.dueDate) < 0;
          return (
            <li key={task.id} className={`flex items-start gap-3 px-5 py-3 ${task.completed ? "bg-slate-50/60" : ""}`}>
              <button
                onClick={() => toggleTask(task)}
                disabled={busy}
                title={task.completed ? "Mark as not done" : "Mark as done"}
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-white ${
                  task.completed
                    ? "border-emerald-500 bg-emerald-500"
                    : "border-slate-300 bg-white hover:border-emerald-400"
                }`}
              >
                {task.completed && (
                  <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5">
                    <path
                      fillRule="evenodd"
                      d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.79 6.8-6.8a1 1 0 0 1 1.4 0Z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-medium ${task.completed ? "text-slate-400 line-through" : "text-slate-800"}`}>
                  {task.title}
                </p>
                {task.description && <p className="text-xs text-slate-500">{task.description}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <DuePill dueDate={task.dueDate} completed={task.completed} />
                  {task.completed ? (
                    <span className="text-xs text-emerald-600">
                      Done {task.completedAt ? fmtDate(task.completedAt) : ""}
                    </span>
                  ) : (
                    overdue && <span className="text-xs text-red-600">Due {fmtDate(task.dueDate)}</span>
                  )}
                  {task.autoCompleted && (
                    <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                      auto
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => removeTask(task)}
                disabled={busy}
                title="Remove task"
                className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-500"
              >
                <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
                  <path d="M6.3 6.3a1 1 0 0 1 1.4 0L10 8.6l2.3-2.3a1 1 0 1 1 1.4 1.4L11.4 10l2.3 2.3a1 1 0 0 1-1.4 1.4L10 11.4l-2.3 2.3a1 1 0 0 1-1.4-1.4L8.6 10 6.3 7.7a1 1 0 0 1 0-1.4Z" />
                </svg>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
