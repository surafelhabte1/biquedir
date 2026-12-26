export {
  getEqubRoundMemberStatus,
  getEqubRoundMemberTotals,
  type EqubRoundMemberStatus,
} from "./collection.js";

export {
  getEqubOverviewSteps,
  subtractMoneyAmounts,
  type EqubOverviewStepKey,
} from "./overview.js";

export interface EqubRules {
  contributionAmount: string;
  currency: string;
  frequencyCode: string;
  frequencyIntervalDays?: number;
  expectedTurnCount?: number;
  durationPeriods?: number;
  /** Maximum participation-position capacity, not distinct Person count. */
  memberCapacity?: number;
  allowMultiplePositions?: boolean;
  /** Exact round number when next-EQUB registration opens, counted from Round 1. */
  memberCarryForwardOpenRoundNo?: number;
  /** @deprecated Legacy setting: 1 = last round, 2 = second-last round. */
  memberCarryForwardLeadRounds?: number;
  /** Officer roles this EQUB uses; unselected roles are hidden from assignment and signatures. */
  officerRoles?: ("CHAIRPERSON" | "SECRETARY" | "COLLECTOR")[];
  sessionSchedule?: string;
  /** Day of week the cycle meets (MONDAY..SUNDAY); used to schedule rounds. */
  meetingDay?: string;
  /** Time of day the cycle meets, as 24h "HH:MM". */
  meetingTime?: string;
  venue?: string;
  /** When winners are decided: PER_ROUND draws each round live; UPFRONT draws the whole
   *  order on day one and each round pays the predetermined winner. Defaults to PER_ROUND. */
  drawMode?: "PER_ROUND" | "UPFRONT";
  /** Draw method is chosen when the payout is conducted, not during cycle setup. */
  selectionMethod?: string;
  paymentMethods?: string[];
  eligibilityRules?: string;
  missedContributionRules?: string;
  penalties?: string;
  /** Per-cycle penalty rules; a cycle's own values always win over any default. */
  penaltyType?: "NONE" | "FIXED" | "PERCENT";
  penaltyValue?: string;
  penaltyGraceDays?: number;
  drawOrderRules?: string;
  payoutConditions?: string;
  hospitalityContribution?: string;
  cycleCompletionRules?: string;
  /** What a member pays the equb to take a round without a draw. */
  roundSalePrice?: string;
}
export interface EqubWorkspace {
  equbWorkspaceId: string;
  name: string;
  organizationCode?: string;
  status: string;
  profile: {
    contributionAmount?: string;
    frequencyCode?: string;
    frequencyIntervalDays?: number;
    hospitalityContribution?: string;
    memberCapacity?: number;
    memberCarryForwardOpenRoundNo?: number;
    /** @deprecated Legacy setting kept to translate existing saved profiles. */
    memberCarryForwardLeadRounds?: number;
    officerRoles?: ("CHAIRPERSON" | "SECRETARY" | "COLLECTOR")[];
    venue?: string;
    sessionSchedule?: string;
    description?: string;
    administrator?: { name: string; phone: string };
    meetingDay?: string;
    meetingTime?: string;
    paymentDeadlineHours?: number;
    guarantorRequired?: boolean;
    consecutiveMissLimit?: number;
    bankAccountInfo?: string;
    bankAccounts?: EqubBankAccount[];
    drawMode?: "PER_ROUND" | "UPFRONT";
  };
  allowedActions?: string[];
}
export interface EqubBankAccount {
  id: string;
  bankName: string;
  accountNumber: string;
  isActive: boolean;
}
export type EqubPenaltyReason =
  | "LATE_PAYMENT"
  | "MISSED_ROUND"
  | "PARTIAL_PAYMENT"
  | "ABSENCE"
  | "OTHER";
export type EqubFeeType = "REGISTRATION" | "ROUND_SALE" | "OTHER";
export interface EqubFinancialAmountSettings {
  penaltyAmounts: Record<EqubPenaltyReason, string>;
  feeAmounts: Record<EqubFeeType, string>;
  customPenaltyAmounts: { id: string; name: string; amount: string }[];
  customFeeAmounts: { id: string; name: string; amount: string }[];
}
export interface EqubTemplate {
  equbTemplateId: string;
  name: string;
  versionNo: number;
  rules: EqubRules;
}
export type EqubParticipantDetail = EqubParticipation & {
  isCurrentUserChairperson: boolean;
};
export interface EqubShareHolder {
  shareHolderId: string;
  /** Only present when the share holder also has a person record. */
  userId?: string | null;
  contributionFraction: number;
  currentStatus: string;
  personName?: string;
  phone?: string;
}
export interface EqubParticipation {
  cycleParticipationId: string;
  userId: string;
  avatarUri?: string | null;
  /** When the person's approved profile photo last changed (null: no photo). */
  profilePhotoUpdatedAt?: string | null;
  participationNo: number;
  contributionFraction?: number;
  currentStatus: string;
  personName?: string;
  phone?: string;
  alternatePhone?: string;
  identityType?: string;
  identityValue?: string;
  role?: string;
  positions?: string;
  email?: string;
  joinedAt?: string;
  turnNo?: number | null;
  expectedContributions?: string;
  recordedContributions?: string;
  outstandingAmount?: string;
  /** Whole-cycle standard savings totals, including future rounds and advance payments. */
  totalPaid?: string;
  totalRemaining?: string;
  totalRounds?: number;
  paidRounds?: number;
  drawnRounds?: number;
  winningPayouts?: Array<{ roundNo: number; status: "PAID" | "PARTIALLY_PAID" | "UNPAID" }>;
  savingPositions?: Array<{ positionNo: number; share: number }>;
  currency?: string;
  payoutStatus?: string;
  shareHolders?: EqubShareHolder[];
  /** Selected to continue into the next cycle. */
  continueNextCycle?: boolean;
  /** This participation was carried over from the previous cycle. */
  carriedOver?: boolean;
  /** May be removed cleanly: true until the member records their first payment. */
  removable?: boolean;
  /** False for the signed-in user's own role; other member roles are officer-editable. */
  roleEditable?: boolean;
}
/** One round's saving obligation for a single position. */
export interface EqubSavingRound {
  obligationId: string;
  roundNo?: number | null;
  dueDate?: string | null;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  currency: string;
  status: string;
}
export interface EqubSavingPenalty {
  savingPenaltyId: string;
  equbObligationId?: string | null;
  roundNo?: number | null;
  amount: string;
  paidAmount: string;
  paidAt?: string | null;
  outstandingAmount: string;
  currency: string;
  reason: string;
  status: string;
  createdAt: string;
  createdByName?: string | null;
  waivedAt?: string | null;
  waiveReason?: string | null;
  /** Payments recorded against this penalty. */
  payments?: EqubSavingPayment[];
  /** Member payment reports that include this penalty. */
  paymentRequests?: EqubSavingRequest[];
}
/** One cell of the collections matrix: a position's obligation for one round. */
export interface EqubCollectionCell {
  obligationId: string;
  roundNo?: number | null;
  dueDate?: string | null;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  penaltyAmount: string;
  penaltyOutstanding: string;
  currency: string;
  status: string;
  /** The member reported a payment for this round and it is awaiting approval. */
  hasPendingRequest: boolean;
}
export interface EqubCollectionRow {
  cycleParticipationId: string;
  userId: string;
  personName?: string;
  phone?: string;
  participationNo: number;
  contributionFraction: number;
  /** More than one when the position is shared, so the grid can mark it. */
  holderCount: number;
  cells: EqubCollectionCell[];
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  penaltyOutstanding: string;
}
export interface EqubCollectionMatrix {
  rounds: Array<{ roundNo: number; dueDate?: string | null }>;
  rows: EqubCollectionRow[];
  savingPerRound: string;
  currency: string;
  roundsGenerated: boolean;
  paymentMethods: string[];
  penaltyType: string;
  penaltyValue?: string;
  penaltyGraceDays?: number;
  suggestedPenalty?: string;
}
/** Everything the cell modal needs, per FR-405 process flow step 2 and FR-502. */
export interface EqubCollectionCellDetail {
  obligationId: string;
  cycleParticipationId: string;
  personName?: string | null;
  participationNo: number;
  positions?: string | null;
  /** Everyone holding a share of this position, the holder first. */
  holders: Array<{
    personName?: string | null;
    share: number;
    isHolder: boolean;
  }>;
  roundNo?: number | null;
  dueDate?: string | null;
  expectedAmount: string;
  receivedAmount: string;
  outstandingAmount: string;
  penaltyAmount: string;
  penaltyOutstanding: string;
  /** The additional expense charged with this round (its own obligation, paid alongside). */
  additionalId?: string | null;
  additionalAmount: string;
  additionalOutstanding: string;
  totalOutstanding: string;
  currency: string;
  status: string;
  payments: EqubSavingPayment[];
  /** Reported by a member and waiting on an officer's decision. */
  pendingRequests: EqubSavingRequest[];
  penalties: EqubSavingPenalty[];
  paymentMethods: string[];
  suggestedPenalty?: string;
  graceDays?: number;
  isOverdue: boolean;
}
/**
 * One member's standing for one round. A member holding several positions appears
 * once with every position listed, and a shared position is represented by its
 * holder with share holders named alongside.
 */
export interface EqubRoundMemberRow {
  userId: string;
  personName?: string | null;
  cycleParticipationIds: string[];
  positions: number[];
  coMemberNames: string[];
  obligationIds: string[];
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  penaltyChargedAmount: string;
  penaltyPaidAmount: string;
  penaltyOutstanding: string;
  /** The additional expense ("additional saving") for this round, kept apart from the saving. */
  additionalExpectedAmount: string;
  additionalPaidAmount: string;
  additionalOutstandingAmount: string;
  currency: string;
  paymentMethod?: string | null;
  /** Latest confirmed payment date for this member's position(s) in the round. */
  paymentDate?: string | null;
  status: string;
  hasPendingRequest: boolean;
  /** Stored advances shown only inside the member payment dialog, not the collection table. */
  futureRoundPayments?: Array<{ roundNo: number; amount: string }>;
}
export interface EqubRoundGroup {
  roundNo: number;
  dueDate?: string | null;
  /** Month name for a monthly cycle, otherwise the due date. */
  label: string;
  isCurrent: boolean;
  /** A winner has been drawn for this round, so the next round may be opened. */
  drawn: boolean;
  /** The newest round, with every member still unpaid and nothing awaiting approval. */
  canRemove: boolean;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  positionCount: number;
  paidPositionCount: number;
  memberCount: number;
  settledCount: number;
  members: EqubRoundMemberRow[];
}
export interface EqubCollectionRounds {
  rounds: EqubRoundGroup[];
  positionCount: number;
  maximumPositions?: number | null;
  savingPerRound: string;
  currency: string;
  roundsGenerated: boolean;
  paymentMethods: string[];
  subscriptionBillingMode?: "PER_ROUND" | null;
  subscriptionScheduleReady?: boolean;
  subscriptionInstallment?: {
    installmentId: string;
    installmentNo: number;
    amountEtb: string;
    status: string;
    paymentMethod: string | null;
    paymentReference: string | null;
    evidenceFileId: string | null;
    submittedAt: string | null;
    reviewNote: string | null;
    notes: string | null;
  };
  suggestedPenalty?: string;
  officers?: Partial<Record<"CHAIRPERSON" | "SECRETARY" | "COLLECTOR", string>>;
}
export interface EqubSavingPaymentAllocation {
  obligationId: string;
  roundNo?: number | null;
  amount: string;
}
export interface EqubSavingPayment {
  paymentId: string;
  /** Portion of the receipt allocated to the round saving or its additional saving. */
  source?: "SAVING" | "ADDITIONAL_SAVING" | "FUTURE_ROUND";
  /** Target round for an advance payment that has not yet been applied to an opened round. */
  targetRoundNo?: number;
  amount: string;
  currency: string;
  paymentMethod: string;
  paidAt: string;
  bankAccountId?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  externalReference?: string | null;
  status: string;
  payerUserId?: string | null;
  payerName?: string | null;
  recordedByName?: string | null;
  recordedByUserId?: string | null;
  allocations: EqubSavingPaymentAllocation[];
  evidenceUrl?: string | null;
  evidenceFileId?: string | null;
}
/** A position's savings standing, used for the admin member list. */
export interface EqubSavingMemberRow {
  cycleParticipationId: string;
  userId: string;
  personName?: string;
  phone?: string;
  participationNo: number;
  positions?: string;
  contributionFraction: number;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  currency: string;
  roundsTotal: number;
  roundsPaid: number;
  roundsMissed: number;
  pendingRequests: number;
  standing: string;
}
export interface EqubSavingMemberPage {
  items: EqubSavingMemberRow[];
  totalItems: number;
  page: number;
  pageSize: number;
  savingPerRound: string;
  currency: string;
  roundsGenerated: boolean;
  roundCount: number;
}
export interface EqubSavingRequest {
  requestId: string;
  /** The position the request was submitted against. */
  cycleParticipationId: string;
  participationNo: number;
  submittedByUserId: string;
  submittedByName?: string | null;
  amount: string;
  currency: string;
  paymentMethod: string;
  paidAt: string;
  externalReference?: string | null;
  evidenceUrl?: string | null;
  evidenceFileId?: string | null;
  memberNote?: string | null;
  allocations: EqubSavingPaymentAllocation[];
  futureRoundPayments?: Array<{
    roundNo: number;
    cycleParticipationIds: string[];
  }>;
  status: string;
  submittedAt: string;
  reviewedAt?: string | null;
  reviewNote?: string | null;
}
/** Everything one member needs in their own savings space. */
export interface EqubMemberSavings {
  cycleId: string;
  cycleName: string;
  cycleParticipationId: string;
  participationNo: number;
  positions: string;
  savingPerRound: string;
  contributionFraction: number;
  currency: string;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  rounds: EqubSavingRound[];
  payments: EqubSavingPayment[];
  requests: EqubSavingRequest[];
  coMembers: EqubShareHolder[];
  paymentMethods: string[];
}
export interface EqubParticipantPage {
  items: EqubParticipation[];
  totalItems: number;
  page: number;
  pageSize: number;
  /** True after the configured next-EQUB member selection opening round. */
  selectionWindowOpen?: boolean;
}
export interface EqubContributionHistoryItem {
  obligationId: string;
  dueDate?: string | null;
  dueSessionNo?: number | null;
  expectedAmount: string;
  recordedAmount: string;
  outstandingAmount: string;
  currency: string;
  status: string;
  payments: {
    amount: string;
    paidAt: string;
    status: string;
    method: string;
  }[];
}
export interface EqubActivationReadiness {
  positionCount: number;
  maximumPositions?: number;
  participantCount?: number;
  maximumParticipants?: number;
  ready: boolean;
  reasons: string[];
}
export interface EqubCycle {
  equbCycleId: string;
  name: string;
  lifecycleStatus: string;
  createdAt?: string;
  equbTemplateId?: string;
  startsOn?: string;
  endsOn?: string;
  /** Current cycle plan's allowed saving frequencies; omitted when unrestricted/unassigned. */
  allowedFrequencies?: string[];
  planLimits?: {
    participantLimit: number | null;
    maximumPoolEtb: number | null;
    activePositions: number;
  };
  /** True when an active per-round subscription has begun or the first saving round exists. */
  maxPositionsLocked?: boolean;
  snapshot: { versionNo: number; rules: EqubRules };
  /** Distinct active members in the cycle; present on the cycles list for the history cards. */
  participantCount?: number;
}

export interface EqubCycleOverview {
  cycle: Pick<
    EqubCycle,
    | "equbCycleId"
    | "name"
    | "lifecycleStatus"
    | "startsOn"
    | "endsOn"
    | "equbTemplateId"
    | "snapshot"
  >;
  participants: { people: number; positions: number };
  contributions: {
    expectedAmount: string;
    collectedAmount: string;
    outstandingAmount: string;
    missedCount: number;
    currency: string;
  };
  payouts: {
    authorizedCount: number;
    fulfilledCount: number;
    authorizedAmount: string;
    fulfilledAmount: string;
    currency: string;
  };
  /** Counts partition the expected rounds: finished, waiting on assigned signatures, or all other unfinished states. */
  roundProgress: {
    total: number;
    awaitingSignature: number;
    finished: number;
    remaining: number;
  };
  expenses: { count: number; amount: string; currency: string };
  income: { count: number; amount: string; currency: string };
  reconciliation: { latestStatus?: string; discrepancyAmount?: string };
}

/**
 * The close-out checklist for an active cycle. The officer clears one step at a
 * time; `nextStep` is the single action still open, and `canFinish` turns true
 * only when every step is done. A recorded difference counts as a completed
 * money check once the officer has reviewed and saved the current totals.
 */
export interface EqubCycleCloseout {
  roundsTotal: number;
  roundsDrawn: number;
  roundsPaid: number;
  outstandingAmount: string;
  currency: string;
  comparisonChecked: boolean;
  reconciled: boolean;
  steps: {
    draw: { done: boolean; remaining: number };
    payout: { done: boolean; remaining: number };
    contributions: { done: boolean; outstandingAmount: string };
    returns: { done: boolean; amount: string };
    reconcile: { done: boolean; discrepancyAmount: string };
    distribute: { done: boolean; netIncome: string };
  };
  nextStep:
    | "draw"
    | "payout"
    | "contributions"
    | "returns"
    | "reconcile"
    | "distribute"
    | null;
  canFinish: boolean;
}

/**
 * The reconciliation for a cycle, the final "Reconcile and close" step. It
 * compares the money collected from members against what was actually paid out,
 * and surfaces income and expenses as supporting totals. Reconciliation is
 * successful — `BALANCED` — only when `discrepancyAmount` is zero; a successful
 * balanced reconciliation is reported separately from a checked difference;
 * either recorded result can be confirmed when closing the cycle.
 */
export interface EqubCycleReconciliation {
  cycleStatus: string;
  currency: string;
  /** True once every round is drawn and paid out and all contributions are settled. */
  canReconcile: boolean;
  totals: {
    collectedContributions: string;
    payoutsFulfilled: string;
    returnedToLeavingMembers: string;
    income: string;
    expenses: string;
    /** Net income already paid out to members, booked as a member-distribution expense. */
    distributed: string;
  };
  expectedTotal: string;
  recordedTotal: string;
  discrepancyAmount: string;
  reconciled: boolean;
  /** True once an administrator has recorded a reconciliation check, balanced or not. */
  comparisonChecked: boolean;
  /** Income less expenses — the surplus shared out equally to members at close. */
  netIncome: string;
  /** The amount still available to distribute (netIncome when positive, else 0). */
  distributable: string;
  /** True once the net income has been paid out to members. */
  distributed: boolean;
  /** Per-member standing: paid in, received back, still owed, and net-income share. */
  members: Array<{
    cycleParticipationId: string;
    participationNo: number;
    personName?: string;
    paidAmount: string;
    returnedAmount: string;
    outstandingAmount: string;
    /** The member's equal share of the net income — paid once distributed, otherwise the planned amount. */
    distributionShare: string;
  }>;
  latest?: {
    status: string;
    expectedTotal: string;
    recordedTotal: string;
    discrepancyAmount: string;
    reconciledAt: string;
  };
}

/** An officer's request for the platform administrator to open the next cycle. */
export interface EqubCycleRequest {
  equbCycleRequestId: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  predecessorCycleId?: string;
  createdCycleId?: string;
  reviewNote?: string;
  requestedAt: string;
  reviewedAt?: string;
}

// Payout and Spinner Types
export type PayoutStatus =
  | "NO_WINNER"
  | "SELECTED"
  | "AUTHORIZED"
  | "FULFILLED"
  | "REJECTED";
export type SelectionMethod = "RANDOM_DRAW" | "AGREED_ORDER" | "ROTATION";
export type PaymentMethod = "CASH" | "MOBILE_TRANSFER" | "BRANCH_TRANSFER";

/** Why a position was held out of a draw; absent when it took part. */
export type DrawExclusionReason =
  | "UNPAID"
  | "ALREADY_WON"
  | "INACTIVE"
  | "WANTS_LAST_ROUND"
  | "PAYOUT_UNFULFILLED"
  /** The position has no saving record for the round, so nothing shows it paid. */
  | "NOT_BILLED"
  /** The shares on the position do not add up to one full saving. */
  | "SHARES_INCOMPLETE";
export interface EligiblePosition {
  cycleParticipationId: string;
  positionNumber: number;
  memberId: string;
  memberName: string;
  /** The other holders of a shared position; empty when one member holds it alone. */
  coMemberNames: string[];
  isEligible: boolean;
  reason?: DrawExclusionReason;
  /** Owed on the round being drawn, which is the justification for UNPAID. */
  outstandingAmount: string;
  drawRound: number | null;
}

export interface PayoutWinner {
  positionNumber: number;
  memberId: string;
  memberName: string;
  selectionMethod: SelectionMethod;
  selectedAt: string;
  selectedBy: string;
}

export interface PayoutAuthorization {
  authorized: boolean;
  authorizedBy: string;
  authorizedAt: string;
  notes?: string;
}

export interface PayoutFulfillment {
  fulfilled: boolean;
  fulfilledBy: string;
  fulfilledAt: string;
  paymentMethod: PaymentMethod;
  reference?: string;
  evidence?: string;
  notes?: string;
}

/** How the round's recipient was decided. */
export type PayoutDecision = "DRAWN" | "SOLD" | "TRANSFERRED";
export interface PayoutDisbursement {
  fulfillmentId: string;
  amount: string;
  paidAt: string;
  paymentMethod: string;
  reference?: string | null;
  evidence?: string | null;
  recordedBy?: string | null;
}
export interface PayoutSignatureSlot {
  role: "WINNER" | "CHAIRPERSON" | "SECRETARY" | "COLLECTOR";
  /** The person who holds this slot, or null when nobody does. */
  label?: string | null;
  /** False when no registered cycle member currently holds this configured role. */
  assigned: boolean;
  signed: boolean;
  signedAt?: string | null;
  codeIssued: boolean;
}
/** One row of the payout table: a round, its recipient and the money. */
export interface PayoutRow {
  payoutId: string;
  period: number;
  decision: PayoutDecision;
  status: string;
  winnerPosition?: number | null;
  winnerName?: string | null;
  /** The other holders when the winning position is shared. */
  winnerCoNames: string[];
  /** Set when the turn moved between members, shown as from and to in the detail. */
  transferredFromName?: string | null;
  transferredToName?: string | null;
  potAmount: string;
  collectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  currency: string;
  signedCount: number;
  requiredSignatureCount: number;
  decidedAt?: string | null;
  finished: boolean;
}
export interface PayoutTable {
  rows: PayoutRow[];
  currency: string;
  savingPerRound: string;
  positions: number;
  exitSettlements: EqubParticipationExitSettlement[];
}

export interface EqubParticipationExitSettlement {
  exitSettlementId: string;
  /** Position numbers the member left; one settlement can cover several. */
  positions: number[];
  memberName: string;
  amount: string;
  currency: string;
  status: "DUE" | "PAID";
  createdAt: string;
  paidAt?: string;
  paymentMethod?: string;
  externalReference?: string;
}
/** One holder's part of the pot on a shared position. */
export interface PayoutHolderShare {
  name: string;
  fraction: string;
  amount: string;
}
export interface PayoutDetail extends PayoutRow {
  /** How the pot divides between the holders; a single entry when the position is not shared. */
  holders: PayoutHolderShare[];
  selectionMethod?: string | null;
  decidedBy?: string | null;
  signatures: PayoutSignatureSlot[];
  disbursements: PayoutDisbursement[];
}
export interface CurrentPayout {
  cycleId: string;
  period: number;
  status: PayoutStatus;
  amount: string;
  currency: string;
  winner?: PayoutWinner;
  authorization?: PayoutAuthorization;
  fulfillment?: PayoutFulfillment;
}

export interface PayoutRecord {
  payoutId: string;
  cycleId: string;
  period: number;
  positionNumber: number;
  memberId: string;
  memberName: string;
  amount: string;
  currency: string;
  status: PayoutStatus;
  winner: PayoutWinner;
  authorization?: PayoutAuthorization;
  fulfillment?: PayoutFulfillment;
}

export interface PayoutConfiguration {
  selectionMethod: SelectionMethod;
  payoutLocation?: string;
  totalPeriods: number;
  currentPeriod: number;
  contributionAmount: string;
  currency: string;
}

export interface EqubContributionPeriodItem {
  sessionNo: number;
  dueDate?: string | null;
  expectedAmount: string;
  collectedAmount: string;
  outstandingAmount: string;
  missedCount: number;
  participantsCount: number;
  status: "UPCOMING" | "DUE" | "OVERDUE" | "COLLECTED" | "PARTIALLY_COLLECTED";
}

export interface EqubContributionActivity {
  contributionAmount: string;
  currency: string;
  frequencyCode: string;
  frequencyIntervalDays?: number;
  totalParticipants: number;
  turnsTaken: number;
  remainingParticipants: number;
  expectedEndPeriod: number;
  expectedEndDate?: string | null;
  overallExpectedAmount: string;
  overallCollectedAmount: string;
  overallOutstandingAmount: string;
  overallMissedCount: number;
  penaltyRules?: string;
  missedContributionRules?: string;
  periods: EqubContributionPeriodItem[];
}

export type ExpenseApprovalStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "VOID";

export interface EqubExpenseItem {
  cycleExpenseId: string;
  cycleId: string;
  roundNo: number;
  expenseName: string;
  category: string;
  description: string;
  amount: string;
  currency: string;
  date: string;
  recordedByUserId: string;
  recordedByName: string;
  approvalStatus: ExpenseApprovalStatus;
  evidence?: string | null;
  reviewedByUserId?: string | null;
  reviewedByName?: string | null;
  reviewedAt?: string | null;
  reviewNotes?: string | null;
  createdAt: string;
}

export interface EqubExpenseSummary {
  roundNo: number;
  totalCount: number;
  totalAmount: string;
  approvedCount: number;
  approvedAmount: string;
  pendingCount: number;
  pendingAmount: string;
  rejectedCount: number;
  rejectedAmount: string;
  currency: string;
}

export interface EqubExpensesResponse {
  currentRound: number;
  availableRounds: number[];
  summary: EqubExpenseSummary;
  expenses: EqubExpenseItem[];
}

export interface RecordExpenseInput {
  roundNo?: number;
  expenseName: string;
  category: string;
  description: string;
  amount: string | number;
  currency?: string;
  date: string;
  evidence?: string | null;
  submitForApproval?: boolean;
}

export interface ReviewExpenseInput {
  approved: boolean;
  notes?: string | null;
}

/** Selling the current round to a member for equb income: the buyer wins the round's pot, and the price they pay is booked as equb income. */
export interface SellRoundForIncomeInput {
  buyerPositionNumber: number;
  buyerMemberId: string;
  amount: string | number;
  notes?: string;
}

export interface EqubCycleIncomeItem {
  cycleIncomeId: string;
  roundNo?: number | null;
  source: string;
  incomeName?: string | null;
  category?: string | null;
  description?: string | null;
  buyerPosition?: number | null;
  amount: string;
  currency: string;
  receivedAt?: string | null;
  recordedByName?: string;
  createdAt: string;
}

export interface EqubIncomeSummary {
  totalCount: number;
  totalAmount: string;
  currency: string;
}

export interface EqubIncomeResponse {
  summary: EqubIncomeSummary;
  income: EqubCycleIncomeItem[];
}

export interface RecordIncomeInput {
  incomeName: string;
  category: string;
  description?: string;
  amount: string | number;
  currency?: string;
  date: string;
  roundNo?: number;
}
