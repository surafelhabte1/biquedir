import type { EqubRules } from "../../../../../packages/contracts/src/equb/index.ts";

export type EqubView = "overview" | "cycles" | "participants" | "savings" | "configuration" | "draw" | "payouts" | "expenses" | "income";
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
  { title: "Cycle contributions and length", fields: ["contributionAmount", "frequencyCode", "frequencyIntervalDays"] },
  { title: "Additional settings", fields: ["meetingDay", "meetingTime", "venue", "memberCapacity"] },
] as const;
export const ruleLabels: Record<keyof EqubRules, string> = {
  contributionAmount: "Saving per round", currency: "Currency", frequencyCode: "Saving frequency",
  frequencyIntervalDays: "Custom interval (days)", expectedTurnCount: "Expected turns", durationPeriods: "Duration (periods)",
  paymentMethods: "Payment methods", hospitalityContribution: "Hospitality contribution", memberCapacity: "Maximum participation positions",
  allowMultiplePositions: "Multiple positions per person", sessionSchedule: "Session schedule", meetingDay: "Meeting day", meetingTime: "Meeting time", venue: "Meeting place", eligibilityRules: "Eligibility rules",
  selectionMethod: "Draw / rotation method", missedContributionRules: "Missed contribution rules", penalties: "Penalties",
  drawOrderRules: "Draw order rules", payoutConditions: "Payout conditions", cycleCompletionRules: "Cycle completion rules",
  penaltyType: "Penalty type", penaltyValue: "Penalty amount or percentage", penaltyGraceDays: "Penalty grace period (days)",
};
export function ruleValue(key: keyof EqubRules, value: EqubRules[keyof EqubRules]) {
  if (value === undefined) return "Not specified";
  if (typeof value === "boolean") return value ? "Allowed" : "Not allowed";
  if (Array.isArray(value)) return value.join(", ");
  if (key === "frequencyCode") return ({ DAILY: "Daily", WEEKLY: "Weekly", BIWEEKLY: "Every 2 weeks", TRIWEEKLY: "Every 3 weeks", MONTHLY: "Monthly", BIMONTHLY: "Every 2 months", QUARTERLY: "Every 3 months", CUSTOM: "Custom interval" } as Record<string, string>)[String(value)] ?? String(value);
  if (key === "meetingDay") { const s = String(value); return s.charAt(0) + s.slice(1).toLowerCase(); }
  return String(value);
}
export function readRules(data: FormData): EqubRules {
  // One full saving is one position and a member may save several, so this stays on
  // unless a control explicitly turns it off. Reading a missing field as false was
  // silently disabling multiple positions on every save.
  const multi = data.get("allowMultiplePositions");
  const result: Record<string, unknown> = {
    currency: "ETB",
    allowMultiplePositions: multi === null ? true : multi === "true",
  };
  for (const section of ruleSections) for (const key of section.fields) {
    const value = String(data.get(key) ?? "").trim();
    if (value) result[key] = ["frequencyIntervalDays", "expectedTurnCount", "durationPeriods", "memberCapacity"].includes(key) ? Number(value) : value;
  }
  return result as unknown as EqubRules;
}
