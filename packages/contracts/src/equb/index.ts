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
  sessionSchedule?: string;
  /** Day of week the cycle meets (MONDAY..SUNDAY); used to schedule rounds. */
  meetingDay?: string;
  /** Time of day the cycle meets, as 24h "HH:MM". */
  meetingTime?: string;
  venue?: string;
  /** Draw method is chosen when the payout is conducted, not during cycle setup. */
  selectionMethod?: string;
  paymentMethods?: string[];
  eligibilityRules?: string;
  missedContributionRules?: string;
  penalties?: string;
  drawOrderRules?: string;
  payoutConditions?: string;
  hospitalityContribution?: string;
  cycleCompletionRules?: string;
}
export interface EqubWorkspace {
  equbWorkspaceId: string;
  name: string;
  organizationCode?: string;
  status: string;
  profile: {
    venue?: string;
    sessionSchedule?: string;
    description?: string;
    administrator?: { name: string; phone: string };
  };
  allowedActions?: string[];
}
export interface EqubTemplate { equbTemplateId: string; name: string; versionNo: number; rules: EqubRules }
export interface EqubCoParticipant {
  coParticipationId: string;
  personId: string;
  contributionFraction: number;
  currentStatus: string;
  personName?: string;
  phone?: string;
}
export interface EqubParticipation {
  cycleParticipationId: string;
  personId: string;
  participationNo: number;
  contributionFraction?: number;
  currentStatus: string;
  personName?: string;
  phone?: string;
  role?: string;
  positions?: string;
  email?: string;
  joinedAt?: string;
  turnNo?: number | null;
  expectedContributions?: string;
  recordedContributions?: string;
  outstandingAmount?: string;
  currency?: string;
  payoutStatus?: string;
  coParticipants?: EqubCoParticipant[];
}
export interface EqubParticipantPage {
  items: EqubParticipation[];
  totalItems: number;
  page: number;
  pageSize: number;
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
  payments: { amount: string; paidAt: string; status: string; method: string }[];
}
export interface EqubActivationReadiness { positionCount: number; maximumPositions?: number; ready: boolean; reasons: string[] }
export interface EqubCycle {
  equbCycleId: string;
  name: string;
  lifecycleStatus: string;
  equbTemplateId?: string;
  startsOn?: string;
  endsOn?: string;
  snapshot: { versionNo: number; rules: EqubRules };
}

export interface EqubCycleOverview {
  cycle: Pick<EqubCycle, "equbCycleId" | "name" | "lifecycleStatus" | "startsOn" | "endsOn" | "equbTemplateId" | "snapshot">;
  participants: { people: number; positions: number };
  contributions: { expectedAmount: string; collectedAmount: string; outstandingAmount: string; missedCount: number; currency: string };
  payouts: { authorizedCount: number; fulfilledCount: number; authorizedAmount: string; fulfilledAmount: string; currency: string };
  expenses: { count: number; amount: string; currency: string };
  income: { count: number; amount: string; currency: string };
  reconciliation: { latestStatus?: string; discrepancyAmount?: string };
  recentActivities: { action: string; occurredAt: string; resourceType?: string }[];
}

// Payout and Spinner Types
export type PayoutStatus = "NO_WINNER" | "SELECTED" | "AUTHORIZED" | "FULFILLED" | "REJECTED";
export type SelectionMethod = "RANDOM_DRAW" | "AGREED_ORDER" | "ROTATION";
export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "MOBILE_MONEY";

export interface EligiblePosition {
  positionNumber: number;
  memberId: string;
  memberName: string;
  isEligible: boolean;
  reason?: string;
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

export type ExpenseApprovalStatus = "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "VOID";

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
