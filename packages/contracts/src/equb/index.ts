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
  selectionMethod: string;
  paymentMethods: string[];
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
export interface EqubParticipation { cycleParticipationId: string; personId: string; participationNo: number; currentStatus: string }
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
