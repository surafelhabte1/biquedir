// Edir contributions - mirrors the admin "contributions" view of
// apps/web/src/features/edir/contributions.tsx.
import type { ContributionInterval } from "../../../../../../packages/contracts/src/edir";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type { ContributionInterval };

export type ContributionMember = {
  membershipId: string;
  memberNumber: string;
  memberName: string;
};

export type PaymentEvidenceFile = {
  fileId: string;
  filename: string;
  mediaType: string;
};

export type ObligationPayment = {
  amount: string;
  paidAt: string;
  method: string;
  reference?: string | null;
  evidence?: PaymentEvidenceFile[];
};

export type Obligation = {
  obligationId: string;
  batchId?: string | null;
  scheduleId?: string | null;
  scheduleInterval?: ContributionInterval | null;
  scheduleCustomIntervalDays?: number | null;
  collectionTime?: string | null;
  membershipId: string;
  memberNumber: string;
  memberName: string;
  type: string;
  reason: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  dueDate: string;
  createdAt?: string;
  amount: string;
  allocatedAmount: string;
  outstandingAmount: string;
  currency: string;
  status: string;
  payments: ObligationPayment[];
};

export type PaymentRequest = {
  requestId: string;
  obligationId: string;
  membershipId?: string;
  memberNumber?: string;
  memberName?: string;
  type: string;
  amount: string;
  currency: string;
  paymentMethod: string;
  paidAt: string;
  externalReference: string | null;
  memberNote: string | null;
  evidenceFileId?: string | null;
  evidenceFilename?: string | null;
  evidenceMediaType?: string | null;
  status: string;
  submittedAt: string;
  reviewNote: string | null;
};

export type ContributionsPage = {
  members: ContributionMember[];
  obligations: Obligation[];
  paymentRequests?: PaymentRequest[];
  amountSettings?: {
    obligationAmounts?: Record<string, string>;
    penaltyAmounts?: Record<string, string>;
    customObligationAmounts?: CustomObligationAmount[];
  };
  generatedCount?: number;
};

export type CustomObligationAmount = {
  id: string;
  name: string;
  amount: string;
};

export type PaymentStatus = "PENDING" | "PAID" | "PARTIAL" | "UNPAID";

export type ContributionPeriod = {
  id: string;
  interval: ContributionInterval | null;
  customIntervalDays: number | null;
  periodStart: string | null;
  periodEnd: string | null;
  dueDate: string;
  members: Obligation[];
};

export const paymentStatusOptions: { value: PaymentStatus; label: string }[] = [
  {
    value: "PENDING",
    label: translateKey(
      en.edir.contributions.pending,
      "edir.contributions.pending",
    ),
  },
  {
    value: "UNPAID",
    label: translateKey(
      en.edir.contributions.unpaid,
      "edir.contributions.unpaid",
    ),
  },
  {
    value: "PARTIAL",
    label: translateKey(en.edir.contributions.partiallyPaid),
  },
  { value: "PAID", label: translateKey(en.edir.contributions.paid3) },
];

export const paymentStatusLabel = (status: PaymentStatus) =>
  i18n.t(
    paymentStatusOptions.find((option) => option.value === status)?.label ??
      status,
  );

export const paymentMethodOptions = [
  {
    value: "CASH",
    label: translateKey(en.edir.contributions.cash, "edir.contributions.cash"),
  },
  {
    value: "MOBILE_TRANSFER",
    label: translateKey(en.edir.contributions.mobileTransfer),
  },
  {
    value: "BRANCH_TRANSFER",
    label: translateKey(en.edir.contributions.branchTransfer),
  },
] as const;

export type PaymentMethod = (typeof paymentMethodOptions)[number]["value"];

const methodLabels: Record<string, string> = {
  CASH: translateKey(en.edir.contributions.cash),
  MOBILE_TRANSFER: translateKey(en.edir.contributions.mobileTransfer),
  BRANCH_TRANSFER: translateKey(en.edir.contributions.branchTransfer),
  // Retired values kept readable for older records.
  BANK_TRANSFER: translateKey(en.edir.contributions.bankTransfer),
  MOBILE_MONEY: translateKey(en.edir.contributions.mobileMoney),
  CHEQUE: "Cheque",
  OTHER: translateKey(en.common.other),
};

export const paymentMethodLabel = (method: string) => {
  const label = methodLabels[method];
  return label ? i18n.t(label) : method.replaceAll("_", " ").toLowerCase();
};

/** Only a transfer carries a transaction id and supporting evidence. */
export const isTransfer = (method: string) => method !== "CASH";

export function evidenceHint(method: string) {
  if (method === "MOBILE_TRANSFER") {
    return translateKey(en.edir.contributions.attachAScreenshotOfTheTransfer);
  }
  if (method === "BRANCH_TRANSFER") {
    return translateKey(
      en.edir.contributions.attachAPhotoOfTheConfirmationPaper,
    );
  }
  return undefined;
}

const intervalLabels: Record<ContributionInterval, string> = {
  WEEKLY: translateKey(en.common.weekly),
  MONTHLY: translateKey(en.common.monthly),
  QUARTERLY: translateKey(en.common.quarterly),
  YEARLY: translateKey(en.common.yearly),
  CUSTOM: translateKey(en.common.custom),
};

export function intervalName(
  interval: ContributionInterval | null,
  customDays?: number | null,
) {
  if (!interval) return null;
  return interval === "CUSTOM"
    ? `Every ${customDays ?? 1} days`
    : i18n.t(intervalLabels[interval]);
}

export function formatEtb(value: string | number) {
  const amount = Number(value);
  return `ETB ${
    Number.isFinite(amount)
      ? new Intl.NumberFormat("en-ET", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(amount)
      : value
  }`;
}

export function formatDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value,
  );
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-ET", { dateStyle: "medium" }).format(date);
}

export function formatDateTime(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en-ET", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export function latestPaidDate(item: Obligation) {
  const latest = item.payments.reduce(
    (current, payment) => (payment.paidAt > current ? payment.paidAt : current),
    "",
  );
  return latest ? formatDate(latest) : "-";
}

/** Payment input default: the outstanding balance without trailing zeros. */
export function paymentInputAmount(value?: string) {
  if (!value) return "";
  const [whole, fraction] = value.split(".");
  const trimmed = fraction?.replace(/0+$/, "");
  return trimmed ? `${whole}.${trimmed}` : (whole ?? "");
}

export function pendingRequestsByObligation(requests: PaymentRequest[] = []) {
  const map = new Map<string, PaymentRequest[]>();
  for (const request of requests) {
    if (request.status !== "PENDING") continue;
    map.set(request.obligationId, [
      ...(map.get(request.obligationId) ?? []),
      request,
    ]);
  }
  return map;
}

export function paymentStatusFor(
  item: Obligation,
  pending: Map<string, PaymentRequest[]>,
): PaymentStatus {
  if (pending.get(item.obligationId)?.length) return "PENDING";
  const outstanding = Number(item.outstandingAmount);
  if (outstanding <= 0) return "PAID";
  const paid = Number(
    item.allocatedAmount ?? Math.max(0, Number(item.amount) - outstanding),
  );
  return paid > 0 ? "PARTIAL" : "UNPAID";
}

// Collection deadline: due date at the schedule's collection time (Addis Ababa).
export function contributionDeadline(item: Obligation) {
  return item.collectionTime
    ? Date.parse(`${item.dueDate}T${item.collectionTime}:00+03:00`)
    : Number.NaN;
}

export function isPenaltyDue(
  item: Obligation,
  pending: Map<string, PaymentRequest[]>,
  now = Date.now(),
) {
  const deadline = contributionDeadline(item);
  return (
    item.type === "REGULAR_CONTRIBUTION" &&
    ["UNPAID", "PARTIAL"].includes(paymentStatusFor(item, pending)) &&
    Number.isFinite(deadline) &&
    now >= deadline
  );
}

export const periodIdFor = (item: Obligation) =>
  item.periodStart && item.periodEnd
    ? `${item.periodStart}_${item.periodEnd}`
    : item.obligationId;

// Regular contributions grouped into collection periods, newest first.
export function contributionPeriods(obligations: Obligation[]) {
  const periods = new Map<string, ContributionPeriod>();
  for (const item of obligations) {
    if (item.type !== "REGULAR_CONTRIBUTION") continue;
    const id = periodIdFor(item);
    const period = periods.get(id) ?? {
      id,
      interval: item.scheduleInterval ?? null,
      customIntervalDays: item.scheduleCustomIntervalDays ?? null,
      periodStart: item.periodStart,
      periodEnd: item.periodEnd,
      dueDate: item.dueDate,
      members: [],
    };
    period.members.push(item);
    periods.set(id, period);
  }
  return [...periods.values()]
    .map((period) => ({
      ...period,
      members: [...period.members].sort((left, right) =>
        left.memberNumber.localeCompare(right.memberNumber, undefined, {
          numeric: true,
        }),
      ),
    }))
    .sort((left, right) => right.dueDate.localeCompare(left.dueDate));
}

export function periodTotals(
  period: ContributionPeriod,
  pending: Map<string, PaymentRequest[]>,
) {
  return {
    collected: period.members.reduce(
      (total, item) => total + Number(item.allocatedAmount || 0),
      0,
    ),
    expected: period.members.reduce(
      (total, item) => total + Number(item.amount || 0),
      0,
    ),
    paidCount: period.members.filter(
      (item) => paymentStatusFor(item, pending) === "PAID",
    ).length,
  };
}

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function localTime(date = new Date()) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

/* ── Penalty fees (one-time obligations) ───────────────────── */

export const obligationTypeLabels: Record<string, string> = {
  REGULAR_CONTRIBUTION: translateKey(en.edir.contributions.regularContribution),
  PENALTY: translateKey(en.edir.penaltyFee),
  ACCIDENT: translateKey(en.edir.amountsettings.accidentRelated),
  DONATION: translateKey(en.edir.amountsettings.donation),
  EVENT: translateKey(en.edir.amountsettings.event),
  OTHER: translateKey(en.common.other),
};

export const penaltyFeeTypeOptions = [
  { value: "PENALTY", label: translateKey(en.edir.penaltyFee) },
  {
    value: "ACCIDENT",
    label: translateKey(en.edir.contributions.accidentRelatedCost),
  },
  {
    value: "DONATION",
    label: translateKey(
      en.edir.amountsettings.donation,
      "edir.amountsettings.donation",
    ),
  },
  { value: "EVENT", label: translateKey(en.edir.amountsettings.event) },
  { value: "OTHER", label: translateKey(en.edir.contributions.otherFee) },
] as const;

export type PenaltyFeeType = (typeof penaltyFeeTypeOptions)[number]["value"];

// Custom obligation types are stored as type OTHER with a "<name>: " reason prefix.
export function customTypeFor(
  reason: string | null,
  customs: CustomObligationAmount[] = [],
) {
  return customs.find((item) => reason?.startsWith(`${item.name}: `));
}

export function obligationTypeName(
  type: string,
  reason: string | null,
  customs: CustomObligationAmount[] = [],
) {
  const customName = customTypeFor(reason, customs)?.name;
  if (customName) return customName;
  const label = obligationTypeLabels[type];
  return label ? i18n.t(label) : type;
}

export type PenaltyFeeCategory = {
  id: string;
  type: string;
  reason: string | null;
  createdAt: string;
  dueDate: string;
  amount: string;
  members: Obligation[];
};

// One-time obligations grouped by the batch they were recorded in, newest first.
export function penaltyFeeCategories(obligations: Obligation[]) {
  const categories = new Map<string, PenaltyFeeCategory>();
  for (const item of obligations) {
    if (item.type === "REGULAR_CONTRIBUTION") continue;
    // Older records predate batch ids; rows created together share these
    // fields and their transaction timestamp, so group them the same way.
    let id = item.batchId ?? item.obligationId;
    if (!item.batchId && item.createdAt) {
      const createdAt = new Date(item.createdAt);
      createdAt.setUTCMilliseconds(0);
      id = `legacy-${[item.type, item.reason ?? "", item.dueDate, item.amount, createdAt.toISOString()].join("|")}`;
    }
    const category = categories.get(id) ?? {
      id,
      type: item.type,
      reason: item.reason,
      createdAt: item.createdAt ?? item.dueDate,
      dueDate: item.dueDate,
      amount: item.amount,
      members: [],
    };
    category.members.push(item);
    categories.set(id, category);
  }
  return [...categories.values()]
    .map((category) => ({
      ...category,
      members: [...category.members].sort((left, right) =>
        left.memberNumber.localeCompare(right.memberNumber, undefined, {
          numeric: true,
        }),
      ),
    }))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export function categoryTotals(
  category: PenaltyFeeCategory,
  pending: Map<string, PaymentRequest[]>,
) {
  return {
    collected: category.members.reduce(
      (total, item) => total + Number(item.allocatedAmount || 0),
      0,
    ),
    expected: category.members.reduce(
      (total, item) => total + Number(item.amount || 0),
      0,
    ),
    paidCount: category.members.filter(
      (item) => paymentStatusFor(item, pending) === "PAID",
    ).length,
  };
}
