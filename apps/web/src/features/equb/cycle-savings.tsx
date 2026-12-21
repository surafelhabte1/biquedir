"use client";
import type {
  EqubBankAccount,
  EqubCycle,
} from "../../../../../packages/contracts/src/equb/index";
import { CollectionsRounds } from "./collections-rounds";

/**
 * Collections is a single surface. Reported payments are reviewed from the record
 * they belong to, and a record's payment history lives in that record, so neither
 * needs a tab of its own.
 */
export function CycleSavings({ tenantId, workspaceId, cycle, workspaceName, actions, memberUserId, bankAccounts = [] }: {
  tenantId: string; workspaceId: string; cycle: EqubCycle; workspaceName: string; actions: string[]; memberUserId?: string; bankAccounts?: EqubBankAccount[];
}) {
  const path = `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycle.equbCycleId)}/savings`;
  return (
    <CollectionsRounds
      path={path}
      tenantId={tenantId}
      workspaceId={workspaceId}
      workspaceName={workspaceName}
      canRecord={actions.includes("EQUB_SAVING_RECORD")}
      memberUserId={memberUserId}
      cycleId={cycle.equbCycleId}
      bankAccounts={bankAccounts}
    />
  );
}
