// Shared human-readable labels for hire lifecycle data.

import type { LeftReason } from "@prisma/client";

export const LEFT_REASONS: { value: LeftReason; label: string; description: string }[] = [
  { value: "MANAGER", label: "Manager", description: "Manager support or the relationship didn't work" },
  { value: "WORK_CULTURE", label: "Work culture", description: "Environment or culture wasn't a fit" },
  { value: "TEAM", label: "Team fit", description: "Teammate relationships weren't compatible" },
  { value: "PAY", label: "Pay", description: "Compensation" },
  { value: "PERSONAL", label: "Personal", description: "Personal reasons outside of work" },
];

export function leftReasonLabel(reason: string | null | undefined): string {
  if (!reason) return "Not recorded";
  return LEFT_REASONS.find((r) => r.value === reason)?.label ?? "Not recorded";
}
