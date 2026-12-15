export type SubscriptionProduct = "EDIR" | "EQUB";
export type BillingMode = "PER_CYCLE" | "PER_ROUND";
export type PaymentMethod = "CASH" | "MOBILE_TRANSFER" | "BRANCH_TRANSFER";

export type SubscriptionScope = {
  tenantId: string;
  product: SubscriptionProduct;
  workspaceId: string;
};

export type SubscriptionRequestHistory = {
  requestId: string;
  requestType: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  amountEtb: string;
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  memberCapacityAdded: number;
  participantCapacityAdded: number;
  smsCapacityAdded: number;
};

export type SubscriptionInstallment = {
  installmentId: string;
  installmentNo: number;
  amountEtb: string;
  dueAfterRound: number;
  dueAt: string | null;
  status: string;
  paidAt: string | null;
  paymentReference: string | null;
  notes: string | null;
};

export type SubscriptionPlan = {
  assignmentId: string;
  tierName: string | null;
  planName: string;
  billingInterval: string;
  billingMode: BillingMode;
  priceEtb: string;
  startedAt: string;
  expiresAt: string | null;
  description: string | null;
  memberLimit: number | null;
  maxPoolEtb: number | null;
  participantLimit: number | null;
  cycleFrequency: string | null;
  maxTenureYears: number | null;
  includedSms: number | null;
  includedFeatures: Array<{ key: string; label: string }>;
  installments: SubscriptionInstallment[];
  usage?: {
    activeMembers?: number;
    remainingMembers?: number | null;
    activeParticipants?: number;
    remainingParticipants?: number | null;
    smsUsedThisPeriod?: number;
    smsRemainingThisPeriod?: number | null;
    smsUsedThisCycle?: number;
    smsRemainingThisCycle?: number | null;
  };
};

export type TenantSubscriptionOverview = {
  tenantId: string;
  tenantName: string;
  asOf: string;
  product: SubscriptionProduct;
  subscriptions: Array<{
    workspaceId: string;
    workspaceName: string;
    workspaceStatus: string | null;
    cycleId: string | null;
    cycleName: string | null;
    cycleStatus: string | null;
    requestHistory: SubscriptionRequestHistory[];
    renewal?: {
      available: boolean;
      planId: string | null;
      amountEtb: string | null;
      reason: string | null;
    };
    plan: SubscriptionPlan | null;
  }>;
};

export type SubscriptionPlanOption = {
  planId: string;
  tierName: string | null;
  name: string;
  description: string | null;
  billingInterval: string;
  priceEtb: string;
  memberLimit: number | null;
  maxTenureYears: number | null;
  participantLimit: number | null;
  maxPoolEtb: string | null;
  cycleFrequency: string | null;
  includedSms: number | null;
  features: Array<{ key: string; label: string }>;
  eligible: boolean;
  reason: string | null;
  isCurrent?: boolean;
};

export type AvailableSubscriptionPlans = {
  currentCount: number;
  pendingRequest: (SubscriptionRequestHistory & {
    planId: string;
    billingMode: BillingMode;
    canCancel: boolean;
  }) | null;
  requestHistory: SubscriptionRequestHistory[];
  plans: SubscriptionPlanOption[];
  currentSubscription: null | {
    subscriptionId: string;
    planId: string;
    billingMode: BillingMode;
    billingInterval: string;
    memberCapacity: number | null;
    participantCapacity: number | null;
    smsCapacity: number | null;
    smsUsed: number;
    additionalMembers: number;
    additionalParticipants: number;
    additionalSms: number;
  };
  roundsGenerated: boolean;
  finishedCycle: boolean;
  planChangeAllowed: boolean;
  addonPricing: {
    memberEtb: string | null;
    participantEtb: string | null;
    smsEtb: string | null;
  };
};

export type PaymentDetails = {
  paymentMethod: PaymentMethod;
  paymentDate: string;
  paymentReference: string;
  evidenceFileId: string;
  note: string;
};

export function formatEtb(value: string | number) {
  return `ETB ${Number(value).toLocaleString("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function todayInEthiopia() {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Africa/Addis_Ababa",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (key: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === key)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function validPaymentDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function formatSubscriptionDate(value: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
