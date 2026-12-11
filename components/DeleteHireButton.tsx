"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function DeleteHireButton({ hireId, hireName }: { hireId: string; hireName: string }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (
      !window.confirm(
        `Remove ${hireName} and all of their tasks and check-ins? This cannot be undone.`
      )
    )
      return;
    setDeleting(true);
    const res = await fetch(`/api/hires/${hireId}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/hires");
      router.refresh();
    } else {
      setDeleting(false);
      window.alert("Could not remove this hire. Please try again.");
    }
  }

  return (
    <button
      onClick={handleDelete}
      disabled={deleting}
      className="rounded-md border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
    >
      {deleting ? "Removing..." : "Remove hire"}
    </button>
  );
}
