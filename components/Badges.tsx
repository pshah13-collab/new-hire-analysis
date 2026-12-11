import type { HireStatus } from "@prisma/client";
import { daysUntil } from "@/lib/format";

// Marks hard-to-replace roles (leads, managers, scarce skills) that get
// priority retention treatment: stricter risk bar, top of every list.
export function PriorityBadge({ highStake }: { highStake: boolean }) {
  if (!highStake) return null;
  return (
    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
      High-stake role
    </span>
  );
}

export function RiskBadge({ atRisk }: { atRisk: boolean }) {
  return atRisk ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
      At risk
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
      On track
    </span>
  );
}

export function StatusBadge({ status }: { status: HireStatus }) {
  const styles: Record<HireStatus, string> = {
    ACTIVE: "bg-sky-100 text-sky-700",
    COMPLETED: "bg-violet-100 text-violet-700",
    LEFT: "bg-slate-200 text-slate-600",
  };
  const labels: Record<HireStatus, string> = {
    ACTIVE: "Active",
    COMPLETED: "Completed 90 days",
    LEFT: "Left",
  };
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${styles[status]}`}>
      {labels[status]}
    </span>
  );
}

// Colored pill for a 1-5 check-in score. 2 or below = warning red.
export function ScorePill({ score, label }: { score: number; label?: string }) {
  const color =
    score <= 2
      ? "bg-red-100 text-red-700"
      : score === 3
        ? "bg-amber-100 text-amber-700"
        : "bg-emerald-100 text-emerald-700";
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${color}`}>
      {label && <span className="font-medium opacity-75">{label}</span>}
      {score}/5
    </span>
  );
}

export function DuePill({ dueDate, completed }: { dueDate: Date | string; completed: boolean }) {
  const days = daysUntil(dueDate);
  if (completed) return null;
  if (days < 0)
    return (
      <span className="rounded-md bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
        Overdue by {Math.abs(days)}d
      </span>
    );
  if (days === 0)
    return (
      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
        Due today
      </span>
    );
  if (days <= 3)
    return (
      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
        Due in {days}d
      </span>
    );
  return (
    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
      Due {new Date(dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
    </span>
  );
}
