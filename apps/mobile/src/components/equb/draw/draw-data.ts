import { apiRequest } from "@/src/services/api";
import type { EqubCollectionRounds } from "../../../../../../packages/contracts/src/equb";
import { workspacePath } from "../workspace-data";
import type {
  BuyRequest,
  DrawEvent,
  DrawScope,
  EligiblePosition,
  PayoutHistoryRow,
} from "./types";

export const drawQueryKey = ({ tenantId, workspaceId, cycleId }: DrawScope) =>
  ["equb-draw", tenantId, workspaceId, cycleId] as const;

export const cyclePath = ({ tenantId, workspaceId, cycleId }: DrawScope) =>
  `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}`;

export const fetchPayoutHistory = (scope: DrawScope) =>
  apiRequest<PayoutHistoryRow[]>(`${cyclePath(scope)}/payouts/history`);

export const fetchCollectionRounds = (scope: DrawScope) =>
  apiRequest<EqubCollectionRounds>(`${cyclePath(scope)}/savings/rounds`);

export const fetchEligiblePositions = (scope: DrawScope, round: number) =>
  apiRequest<EligiblePosition[]>(
    `${cyclePath(scope)}/payouts/eligible-positions?round=${round}`,
  );

export const selectWinner = (
  scope: DrawScope,
  position: EligiblePosition,
  round: number,
) =>
  apiRequest(`${cyclePath(scope)}/payouts/select-winner`, {
    method: "POST",
    data: { positionNumber: position.positionNumber, memberId: position.memberId, round },
  });

// Mirrors the officer's spin to members watching on the web. Best effort.
export const broadcastDraw = (scope: DrawScope, event: DrawEvent) =>
  apiRequest(`${cyclePath(scope)}/payouts/draw-broadcast`, {
    method: "POST",
    data: { event },
  }).catch(() => undefined);

export const fetchBuyRequests = (scope: DrawScope, round: number) =>
  apiRequest<BuyRequest[]>(`${cyclePath(scope)}/payouts/buy-requests?round=${round}`);

export const registerBuyRequest = (
  scope: DrawScope,
  round: number,
  position: EligiblePosition,
) =>
  apiRequest(`${cyclePath(scope)}/payouts/buy-requests`, {
    method: "POST",
    data: { roundNo: round, positionNumber: position.positionNumber, memberId: position.memberId },
  });

export const cancelBuyRequest = (scope: DrawScope, requestId: string) =>
  apiRequest(`${cyclePath(scope)}/payouts/buy-requests/${requestId}/cancel`, {
    method: "POST",
    // The API rejects a POST without a JSON content type, so send an empty body.
    data: {},
  });

export const sellRoundForIncome = (
  scope: DrawScope,
  round: number,
  data: { buyerPositionNumber: number; buyerMemberId: string; amount?: string; notes?: string },
) =>
  apiRequest(`${cyclePath(scope)}/payouts/sell-for-income`, {
    method: "POST",
    data: { ...data, roundNo: round },
  });
