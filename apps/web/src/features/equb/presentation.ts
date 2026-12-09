import type { EqubRules } from "../../../../../packages/contracts/src/equb/index.ts";
import { formatDate } from "../../components/ui/format";

export type EqubView = "overview" | "cycles" | "participants" | "savings" | "configuration" | "draw" | "payouts" | "expenses" | "income" | "reconcile" | "audit-log" | "rules";
export function equbCycleDate(createdAt?: string) {
  return createdAt ? formatDate(createdAt) : "Date unavailable";
}

export function equbPath(tenantId: string, view: EqubView = "overview", workspaceId?: string, cycleId?: string, cycleStatus?: "active" | "finished", hideCycleId?: string) {
  const query = new URLSearchParams();
  if (workspaceId) query.set("equb", workspaceId);
  if (cycleId) query.set("cycle", cycleId);
  if (view === "cycles" && cycleStatus === "finished") query.set("cycleStatus", "finished");
  // On the bare history list, carry the cycle the operator came from so it can be kept out
  // of the cards — it is the one they are already viewing.
  if (view === "cycles" && !cycleId && hideCycleId) query.set("hideCycle", hideCycleId);
  return `/workspace/${encodeURIComponent(tenantId)}/equb${view === "overview" ? "" : `/${view}`}${query.size ? `?${query}` : ""}`;
}
const finishedCycleStatuses = new Set(["COMPLETED", "CLOSED", "FINISHED", "CANCELLED", "ARCHIVED"]);
export function cycleListGroup(status: string): "active" | "finished" {
  return finishedCycleStatuses.has(status.toUpperCase()) ? "finished" : "active";
}
export const ruleSections = [
  { title: "Saving and length", fields: ["contributionAmount", "hospitalityContribution", "frequencyCode", "frequencyIntervalDays", "memberCapacity"] },
] as const;
export const ruleLabels: Record<keyof EqubRules, string> = {
  contributionAmount: "Saving per round", currency: "Currency", frequencyCode: "Saving frequency",
  frequencyIntervalDays: "Custom interval (days)", expectedTurnCount: "Expected turns", durationPeriods: "Duration (periods)",
  paymentMethods: "Accepted ways to pay", hospitalityContribution: "Additional contribution per round", memberCapacity: "Maximum positions",
  memberCarryForwardOpenRoundNo: "Member registration opens",
  memberCarryForwardLeadRounds: "Previous registration timing",
  allowMultiplePositions: "Multiple positions per person", sessionSchedule: "Session schedule", meetingDay: "Meeting day", meetingTime: "Meeting time", venue: "Meeting place", eligibilityRules: "Eligibility rules",
  selectionMethod: "How the winner is decided", drawMode: "Draw style", missedContributionRules: "What happens when a round is missed", penalties: "Penalties",
  drawOrderRules: "Draw order rules", payoutConditions: "Payout conditions", cycleCompletionRules: "When the cycle is finished",
  penaltyType: "Late payment penalty", penaltyValue: "Penalty charged", penaltyGraceDays: "Days late before a penalty applies",
  roundSalePrice: "Price to buy a round", officerRoles: "Officer roles",
};
export function ruleValue(key: keyof EqubRules, value: EqubRules[keyof EqubRules]) {
  if (value === undefined) return "Not specified";
  if (typeof value === "boolean") return value ? "Allowed" : "Not allowed";
  if (Array.isArray(value)) return value.join(", ");
  if (key === "frequencyCode") return ({ DAILY: "Daily", WEEKLY: "Weekly", BIWEEKLY: "Every 2 weeks", TRIWEEKLY: "Every 3 weeks", MONTHLY: "Monthly", BIMONTHLY: "Every 2 months", QUARTERLY: "Every 3 months", CUSTOM: "Custom interval" } as Record<string, string>)[String(value)] ?? String(value);
  if (key === "meetingDay") { const s = String(value); return s.charAt(0) + s.slice(1).toLowerCase(); }
  if (key === "drawMode") return value === "UPFRONT" ? "All at once (day one)" : "Each round";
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
