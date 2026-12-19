"use server";
import { edirAction } from "./actions";

export async function manageEdirBenefits(tenantId: string, workspaceId: string, operation: "reportDeathEvent" | "benefitSupport" | "benefitAssistance" | "benefitDecision" | "benefitFulfillment" | "benefitMembers" | "reviewDeathReport", input: unknown) {
  return edirAction(tenantId, operation, workspaceId, input);
}
