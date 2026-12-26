import type { EqubRoundMemberRow } from "./index.js";

export type EqubRoundMemberStatus = {
  status: "IN_REVIEW" | "PAID" | "UNPAID";
  note?: "penalty due" | "part paid";
};

export function getEqubRoundMemberStatus(
  member: EqubRoundMemberRow,
): EqubRoundMemberStatus {
  if (member.hasPendingRequest) return { status: "IN_REVIEW" };
  if (
    Number(member.penaltyOutstanding) > 0 &&
    Number(member.outstandingAmount) +
      Number(member.additionalOutstandingAmount || 0) <=
      0
  ) {
    return { status: "UNPAID", note: "penalty due" };
  }
  if (member.status === "PAID") return { status: "PAID" };
  if (member.status === "MISSED") return { status: "UNPAID" };
  if (member.status === "PARTIALLY_PAID") {
    return { status: "UNPAID", note: "part paid" };
  }
  return { status: "UNPAID" };
}

export function getEqubRoundMemberTotals(member: EqubRoundMemberRow) {
  return {
    expectedAmount:
      Number(member.expectedAmount) +
      Number(member.additionalExpectedAmount || 0) +
      Number(member.penaltyChargedAmount || 0),
    paidAmount:
      Number(member.paidAmount) +
      Number(member.additionalPaidAmount || 0) +
      Number(member.penaltyPaidAmount || 0),
    outstandingAmount:
      Number(member.outstandingAmount) +
      Number(member.additionalOutstandingAmount || 0) +
      Number(member.penaltyOutstanding || 0),
  };
}
