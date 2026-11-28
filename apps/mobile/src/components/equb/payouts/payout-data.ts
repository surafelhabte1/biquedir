import { apiRequest } from "@/src/services/api";
import type {
  PayoutDetail,
  PayoutTable,
} from "../../../../../../packages/contracts/src/equb";
import { workspacePath } from "../workspace-data";

export type PayoutScope = {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
};

export const payoutRecordsQueryKey = ({
  tenantId,
  workspaceId,
  cycleId,
}: PayoutScope) =>
  ["equb-payout-records", tenantId, workspaceId, cycleId] as const;

export const payoutBasePath = ({
  tenantId,
  workspaceId,
  cycleId,
}: PayoutScope) =>
  `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;

export const payoutRecordsPath = (scope: PayoutScope) =>
  `${payoutBasePath(scope)}/payout-records`;

export const fetchPayoutTable = (scope: PayoutScope) =>
  apiRequest<PayoutTable>(payoutRecordsPath(scope));

export const fetchPayoutDetail = (scope: PayoutScope, payoutId: string) =>
  apiRequest<PayoutDetail>(
    `${payoutRecordsPath(scope)}/${encodeURIComponent(payoutId)}`,
  );
