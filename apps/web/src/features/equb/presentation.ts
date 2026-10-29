import type { EqubRules } from "../../../../../packages/contracts/src/equb/index.ts";

export type EqubView = "overview" | "cycles" | "participants" | "configuration";
export function equbPath(tenantId: string, view: EqubView = "overview", workspaceId?: string, cycleId?: string) {
  const query = new URLSearchParams();
  if (workspaceId) query.set("equb", workspaceId);
  if (cycleId) query.set("cycle", cycleId);
  return `/workspace/${encodeURIComponent(tenantId)}/equb${view === "overview" ? "" : `/${view}`}${query.size ? `?${query}` : ""}`;
}
export const ruleSections = [
  { title: "Contributions & duration", fields: ["contributionAmount", "currency", "frequencyCode", "frequencyIntervalDays", "expectedTurnCount", "durationPeriods", "paymentMethods", "hospitalityContribution"] },
  { title: "Participation & schedule", fields: ["memberCapacity", "allowMultiplePositions", "sessionSchedule", "venue", "eligibilityRules"] },
  { title: "Selection & operating rules", fields: ["selectionMethod", "missedContributionRules", "penalties", "drawOrderRules", "payoutConditions", "cycleCompletionRules"] },
] as const;
export const ruleLabels: Record<keyof EqubRules, string> = {
  contributionAmount: "Contribution per period", currency: "Currency", frequencyCode: "Frequency code",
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
  if (key === "frequencyCode") return ({ DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly" } as Record<string, string>)[String(value)] ?? String(value);
  return String(value);
}
export function readRules(data: FormData): EqubRules {
  const result: Record<string, unknown> = {};
  for (const section of ruleSections) for (const key of section.fields) {
    const value = String(data.get(key) ?? "").trim();
    if (key === "allowMultiplePositions") result[key] = data.get(key) === "on";
    else if (key === "paymentMethods") result[key] = value.split(",").map(item => item.trim()).filter(Boolean);
    else if (value) result[key] = ["frequencyIntervalDays", "expectedTurnCount", "durationPeriods", "memberCapacity"].includes(key) ? Number(value) : value;
  }
  return result as unknown as EqubRules;
}
