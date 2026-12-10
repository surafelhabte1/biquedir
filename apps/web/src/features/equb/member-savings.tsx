// Shape of the member-portal EQUB savings payload
// (`GET /api/member-portal/{tenant}/EQUB/savings`). These types are shared by the member
// overview. The member's own "report a payment" flow lives in `collections-rounds.tsx`
// (member-self mode), so there is no separate member savings screen here.

export type MemberSavingRound = {
  obligationId: string;
  roundNo: number | null;
  dueDate: string | null;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  additionalOutstandingAmount?: string;
  penaltyOutstandingAmount?: string;
  currency: string;
  status: string;
};

export type MemberSavingRequest = {
  requestId: string;
  amount: string;
  currency: string;
  paymentMethod: string;
  paidAt: string;
  externalReference: string | null;
  evidenceUrl: string | null;
  memberNote: string | null;
  allocations: Array<{ obligationId?: string; roundNo?: number | null; amount?: string }>;
  status: string;
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
};

export type MemberSavingCycle = {
  cycleId: string;
  cycleName: string;
  cycleStatus: string;
  cycleParticipationId: string;
  participationNo: number;
  contributionFraction: number;
  /** Portion of this position that belongs to the signed-in member. */
  myShare?: number;
  savingPerRound: string;
  additionalPerRound?: string;
  totalRounds?: number;
  currency: string;
  paymentMethods: string[];
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  penaltyChargedAmount?: string;
  penaltyPaidAmount?: string;
  penaltyOutstandingAmount?: string;
  additionalChargedAmount?: string;
  additionalPaidAmount?: string;
  additionalOutstandingAmount?: string;
  /** Confirmed payments for rounds that have not been opened yet. */
  advancePaidAmount?: string;
  advanceSavingPaidAmount?: string;
  advanceAdditionalPaidAmount?: string;
  advancePaidRounds?: number[];
  rounds: MemberSavingRound[];
  requests: MemberSavingRequest[];
};
