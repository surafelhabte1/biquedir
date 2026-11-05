import type { EqubRules } from "../../../../../packages/contracts/src/equb/index.ts";

export type EqubView = "overview" | "cycles" | "participants" | "contributions" | "configuration" | "payouts" | "expenses";
export function equbPath(tenantId: string, view: EqubView = "overview", workspaceId?: string, cycleId?: string, cycleStatus?: "active" | "finished") {
  const query = new URLSearchParams();
  if (workspaceId) query.set("equb", workspaceId);
  if (cycleId) query.set("cycle", cycleId);
  if (view === "cycles" && cycleStatus === "finished") query.set("cycleStatus", "finished");
  return `/workspace/${encodeURIComponent(tenantId)}/equb${view === "overview" ? "" : `/${view}`}${query.size ? `?${query}` : ""}`;
}
const finishedCycleStatuses = new Set(["COMPLETED", "CLOSED", "FINISHED", "CANCELLED", "ARCHIVED"]);
export function cycleListGroup(status: string): "active" | "finished" {
  return finishedCycleStatuses.has(status.toUpperCase()) ? "finished" : "active";
}
export const ruleSections = [
  { title: "Cycle contributions and length", fields: ["contributionAmount", "frequencyCode", "frequencyIntervalDays", "expectedTurnCount", "durationPeriods"] },
] as const;
export const ruleLabels: Record<keyof EqubRules, string> = {
  contributionAmount: "Contribution per period", currency: "Currency", frequencyCode: "Contribution frequency",
  frequencyIntervalDays: "Custom interval (days)", expectedTurnCount: "Expected turns", durationPeriods: "Duration (periods)",
  paymentMethods: "Payment methods", hospitalityContribution: "Hospitality contribution", memberCapacity: "Maximum participation positions",
  allowMultiplePositions: "Multiple positions per person", sessionSchedule: "Session schedule", venue: "Venue", eligibilityRules: "Eligibility rules",
  selectionMethod: "Draw / rotation method", missedContributionRules: "Missed contribution rules", penalties: "Penalties",
  drawOrderRules: "Draw order rules", payoutConditions: "Payout conditions", cycleCompletionRules: "Cycle completion rules",
};
export function ruleValue(key: keyof EqubRules, value: EqubRules[keyof EqubRules]) {
  if (value === undefined) return "Not specified";
  if (typeof value === "boolean") return value ? "Allowed" : "Not allowed";
  if (Array.isArray(value)) return value.join(", ");
  if (key === "frequencyCode") return ({ DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly", CUSTOM: "Custom interval" } as Record<string, string>)[String(value)] ?? String(value);
  return String(value);
}
export function readRules(data: FormData): EqubRules {
  const result: Record<string, unknown> = { currency: "ETB", allowMultiplePositions: data.get("allowMultiplePositions") === "true" };
  for (const section of ruleSections) for (const key of section.fields) {
    const value = String(data.get(key) ?? "").trim();
    if (value) result[key] = ["frequencyIntervalDays", "expectedTurnCount", "durationPeriods"].includes(key) ? Number(value) : value;
  }
  return result as unknown as EqubRules;
}
