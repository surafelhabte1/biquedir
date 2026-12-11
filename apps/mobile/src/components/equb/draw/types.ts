// Equb draw - mirrors apps/web/src/features/equb/payout-draw.tsx.
import type { EligiblePosition } from "../../../../../../packages/contracts/src/equb";

export type { EligiblePosition };

export type DrawMode = "PER_ROUND" | "UPFRONT";
export type DrawScope = { tenantId: string; workspaceId: string; cycleId: string };

export type DrawRound = { roundNo: number; label: string };

export type PayoutHistoryRow = {
  period: number;
  status: string;
  positionNumber: number | null;
  memberName: string;
  amount: string;
};

export type RoundWinner = { positionNumber: number; memberName: string; amount?: string };

export type BuyRequest = {
  buyRequestId: string;
  roundNo: number;
  requesterUserId: string;
  requesterPosition: number;
  requesterName: string;
  status: string;
  registeredAt: string;
};

export type DrawEvent = {
  kind: "draw-start" | "winner-dismissed" | "round-changed" | "countdown";
  round?: number;
  positionNumber?: number;
  memberName?: string;
  countdown?: number;
};

export type DrawStreamEvent =
  | { kind: "countdown"; cycleId: string; round: number; countdown: 1 | 2 | 3 | 4 | 5 }
  | {
      kind: "draw-start" | "confirmed";
      cycleId: string;
      round: number;
      positionNumber: number;
      memberName: string;
    }
  | { kind: "winner-dismissed" | "round-changed"; cycleId: string; round: number }
  | { kind: "positions-changed"; cycleId: string };

// A round counts as drawn once its payout has a winner.
export const drawnStatuses = ["SELECTED", "AUTHORIZED", "FULFILLED"];

export const SPIN_MS = 4200;

export const holders = (position: EligiblePosition) =>
  [position.memberName, ...position.coMemberNames].join(", ");

// Same palette as the web wheel.
export function segmentColor(index: number, total: number) {
  const hue = 188 + (index * 150) / Math.max(total, 1);
  return `hsl(${hue}, 58%, ${index % 2 === 0 ? 38 : 48}%)`;
}
