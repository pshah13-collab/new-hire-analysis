"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { HireStatus } from "@prisma/client";
import { toDateInputValue } from "@/lib/format";
import { LEFT_REASONS } from "@/lib/labels";

type ExistingHire = {
  id: string;
  name: string;
  email: string;
  role: string;
  department: string;
  managerName: string;
  startDate: Date | string;
  status: HireStatus;
  highStake?: boolean;
  leftDate?: Date | string | null;
  leftReason?: string | null;
};

const emptyForm = {
  name: "",
  email: "",
  role: "",
  department: "",
  managerName: "",
  startDate: "",
  status: "ACTIVE" as HireStatus,
  highStake: false,
  leftDate: "",
  leftReason: "",
};

const input =
  "w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100";
const label = "mb-1 block text-xs font-semibold text-slate-600";

export default function HireForm({
  mode,
  hire,
  onDone,
}: {
  mode: "create" | "edit";
  hire?: ExistingHire;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [form, setForm] = useState(() =>
    hire
      ? {
          name: hire.name,
          email: hire.email,
          role: hire.role,
          department: hire.department,
          managerName: hire.managerName,
          startDate: toDateInputValue(hire.startDate),
          status: hire.status,
          highStake: hire.highStake ?? false,
          leftDate: hire.leftDate ? toDateInputValue(hire.leftDate) : "",
          leftReason: hire.leftReason ?? "",
        }
      : emptyForm
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    setGeneralError(null);

    const res = await fetch(mode === "create" ? "/api/hires" : `/api/hires/${hire!.id}`, {
      method: mode === "create" ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    setSaving(false);

    if (res.ok) {
      if (mode === "create") {
        const created = await res.json();
        router.push(`/hires/${created.id}`);
      } else {
        router.refresh();
        onDone?.();
      }
      return;
    }

    let payload: { error?: string; errors?: Record<string, string> } | null = null;
    try {
      payload = await res.json();
    } catch {
      /* ignore */
    }
    if (payload?.errors) setFieldErrors(payload.errors);
    else setGeneralError(payload?.error ?? "Something went wrong. Please try again.");
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
      {generalError && (
        <div className="sm:col-span-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {generalError}
        </div>
      )}

      <div>
        <label className={label}>Full name</label>
        <input className={input} value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="Jane Doe" />
        {fieldErrors.name && <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>}
      </div>

      <div>
        <label className={label}>Work email</label>
        <input className={input} value={form.email} onChange={(e) => set("email", e.target.value)} placeholder="jane.doe@example.com" />
        {fieldErrors.email && <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>}
      </div>

      <div>
        <label className={label}>Role</label>
        <input className={input} value={form.role} onChange={(e) => set("role", e.target.value)} placeholder="Software Engineer" />
        {fieldErrors.role && <p className="mt-1 text-xs text-red-600">{fieldErrors.role}</p>}
      </div>

      <div>
        <label className={label}>Department</label>
        <input className={input} value={form.department} onChange={(e) => set("department", e.target.value)} placeholder="Engineering" />
        {fieldErrors.department && <p className="mt-1 text-xs text-red-600">{fieldErrors.department}</p>}
      </div>

      <div>
        <label className={label}>Manager</label>
        <input className={input} value={form.managerName} onChange={(e) => set("managerName", e.target.value)} placeholder="Dana Whitfield" />
        {fieldErrors.managerName && <p className="mt-1 text-xs text-red-600">{fieldErrors.managerName}</p>}
      </div>

      <div>
        <label className={label}>Start date</label>
        <input type="date" className={input} value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
        {fieldErrors.startDate && <p className="mt-1 text-xs text-red-600">{fieldErrors.startDate}</p>}
        {mode === "edit" && (
          <p className="mt-1 text-xs text-slate-400">
            Moving the start date reschedules all open tasks and check-ins.
          </p>
        )}
      </div>

      {mode === "edit" && (
        <div>
          <label className={label}>Status</label>
          <select className={input} value={form.status} onChange={(e) => set("status", e.target.value as HireStatus)}>
            <option value="ACTIVE">Active</option>
            <option value="COMPLETED">Completed 90 days</option>
            <option value="LEFT">Left the company</option>
          </select>
        </div>
      )}

      {mode === "edit" && form.status === "LEFT" && (
        <>
          <div>
            <label className={label}>Departure date</label>
            <input type="date" className={input} value={form.leftDate} onChange={(e) => set("leftDate", e.target.value)} />
            {fieldErrors.leftDate && <p className="mt-1 text-xs text-red-600">{fieldErrors.leftDate}</p>}
          </div>
          <div>
            <label className={label}>Reason for leaving</label>
            <select className={input} value={form.leftReason} onChange={(e) => set("leftReason", e.target.value)}>
              <option value="">Select a reason...</option>
              {LEFT_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            {fieldErrors.leftReason && <p className="mt-1 text-xs text-red-600">{fieldErrors.leftReason}</p>}
          </div>
        </>
      )}

      <label className="flex items-start gap-3 rounded-md border border-slate-200 px-3 py-2.5 sm:col-span-2">
        <input
          type="checkbox"
          checked={form.highStake}
          onChange={(e) => set("highStake", e.target.checked)}
          className="mt-0.5 h-4 w-4"
        />
        <span>
          <span className="block text-sm font-medium text-slate-800">High-stake role</span>
          <span className="block text-xs text-slate-500">
            Leads, managers or hard-to-replace skills — held to a stricter risk bar and shown first everywhere.
          </span>
        </span>
      </label>

      <div className="flex items-center gap-2 sm:col-span-2">
        <button
          type="submit"
          disabled={saving}
          className="rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
        >
          {saving ? "Saving..." : mode === "create" ? "Add new hire" : "Save changes"}
        </button>
        {onDone && (
          <button
            type="button"
            onClick={onDone}
            className="rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
        )}
        {mode === "create" && (
          <p className="text-xs text-slate-400">
            Creates the default onboarding checklist and 30/60/90 day check-ins automatically.
          </p>
        )}
      </div>
    </form>
  );
}
