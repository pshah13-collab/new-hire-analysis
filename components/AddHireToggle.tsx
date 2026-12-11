"use client";

import { useState } from "react";
import HireForm from "@/components/HireForm";

export default function AddHireToggle() {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-sky-700"
      >
        + Add new hire
      </button>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-4 font-semibold">Add a new hire</h2>
      <HireForm mode="create" onDone={() => setOpen(false)} />
    </div>
  );
}
