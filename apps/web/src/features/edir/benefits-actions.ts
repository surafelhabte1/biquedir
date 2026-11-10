"use server";
import { edirAction } from "./actions";

export async function manageEdirBenefits(tenantId: string, workspaceId: string, operation: "reportDeathEvent" | "benefitSupport" | "benefitAssistance" | "benefitDecision" | "benefitFulfillment" | "benefitMembers", input: unknown) {
  return edirAction(tenantId, operation, workspaceId, input);
}
