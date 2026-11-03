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
  status: string;
  profile: { venue?: string; sessionSchedule?: string; description?: string };
  allowedActions?: string[];
}
export interface EqubTemplate { equbTemplateId: string; name: string; versionNo: number; rules: EqubRules }
export interface EqubParticipation {
  cycleParticipationId: string;
  personId: string;
  participationNo: number;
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
  reconciliation: { latestStatus?: string; discrepancyAmount?: string };
  recentActivities: { action: string; occurredAt: string; resourceType?: string }[];
}
