// Equb setup - mirrors apps/web/src/features/equb/equb-settings.tsx.
import type {
  EqubCycle,
  EqubFeeType,
  EqubFinancialAmountSettings,
  EqubPenaltyReason,
  EqubWorkspace,
} from "../../../../../../packages/contracts/src/equb";

export type { EqubFinancialAmountSettings };
export type EqubProfile = EqubWorkspace["profile"];
export type EqubPlanLimits = NonNullable<EqubCycle["planLimits"]>;
export type CustomAmount = { id: string; name: string; amount: string };

export type SetupScope = { tenantId: string; workspaceId: string };

export type AmountSection = "penalties" | "fees";
export type SetupFormSection = "general" | AmountSection;

export const isSetupFormSection = (value?: string): value is SetupFormSection =>
  value === "general" || value === "penalties" || value === "fees";

export const frequencies = [
  { value: "WEEKLY", label: "Weekly" },
  { value: "BIWEEKLY", label: "Every 2 weeks" },
  { value: "TRIWEEKLY", label: "Every 3 weeks" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "BIMONTHLY", label: "Every 2 months" },
  { value: "QUARTERLY", label: "Every 3 months" },
  { value: "CUSTOM", label: "Custom interval" },
];

export const frequencyLabel = (code: string) =>
  frequencies.find((frequency) => frequency.value === code)?.label ?? code;

export const meetingDays = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;

export const dayLabel = (day: string) =>
  day.charAt(0) + day.slice(1).toLowerCase();

export const drawModes = [
  { value: "PER_ROUND", label: "Each round" },
  { value: "UPFRONT", label: "All at once (day one)" },
];

export const drawModeLabel = (mode?: string) =>
  mode === "UPFRONT" ? "All at once (day one)" : "Each round";

// A finished cycle is read-only, as on the web.
const finishedStatuses = ["COMPLETED", "CLOSED", "CANCELLED", "ARCHIVED", "FINISHED"];
export const isFinishedCycle = (cycle?: EqubCycle | null) =>
  Boolean(cycle && finishedStatuses.includes(cycle.lifecycleStatus));

type AmountSectionDefinition = {
  title: string;
  description: string;
  amountsKey: "penaltyAmounts" | "feeAmounts";
  customKey: "customPenaltyAmounts" | "customFeeAmounts";
  customGroup: "penalty" | "fee";
  fields: { key: EqubPenaltyReason | EqubFeeType; label: string }[];
};

export const amountSectionOrder: AmountSection[] = ["penalties", "fees"];

export const amountSections: Record<AmountSection, AmountSectionDefinition> = {
  penalties: {
    title: "Penalty amounts",
    description: "Default amounts used when penalizing members.",
    amountsKey: "penaltyAmounts",
    customKey: "customPenaltyAmounts",
    customGroup: "penalty",
    fields: [
      { key: "LATE_PAYMENT", label: "Late payment" },
      { key: "MISSED_ROUND", label: "Missed round" },
      { key: "PARTIAL_PAYMENT", label: "Partial payment" },
      { key: "ABSENCE", label: "Absence from draw" },
      { key: "OTHER", label: "Other" },
    ],
  },
  fees: {
    title: "Fee amounts",
    description: "Default amounts used when charging fees.",
    amountsKey: "feeAmounts",
    customKey: "customFeeAmounts",
    customGroup: "fee",
    fields: [
      { key: "REGISTRATION", label: "Registration fee" },
      { key: "ROUND_SALE", label: "Round sale price" },
      { key: "OTHER", label: "Other" },
    ],
  },
};

export const emptyAmountSettings: EqubFinancialAmountSettings = {
  penaltyAmounts: {
    LATE_PAYMENT: "",
    MISSED_ROUND: "",
    PARTIAL_PAYMENT: "",
    ABSENCE: "",
    OTHER: "",
  },
  feeAmounts: { REGISTRATION: "", ROUND_SALE: "", OTHER: "" },
  customPenaltyAmounts: [],
  customFeeAmounts: [],
};

// Same rule as packages/validation money amounts.
const moneyPattern = /^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/;
export const isMoney = (value: string) => moneyPattern.test(value);
export const isPositiveMoney = (value: string) =>
  isMoney(value) && Number(value) > 0;
export const isWholeNumber = (value: string) => /^\d+$/.test(value);

export function formatEtb(value?: string | null) {
  if (!value) return "Not set";
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return value;
  return `ETB ${parsed.toLocaleString("en-ET", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

// Same caps the web form puts on the saving amount and position count.
export function setupLimits(
  planLimits: EqubPlanLimits | undefined,
  amount: string,
  memberCapacity: string,
) {
  const activePositions = Math.max(1, planLimits?.activePositions ?? 1);
  const plannedPositions =
    Number(memberCapacity) > 0 ? Number(memberCapacity) : activePositions;
  const maxSavingAmount =
    planLimits?.maximumPoolEtb == null
      ? 100000
      : Math.min(
          100000,
          Math.floor((planLimits.maximumPoolEtb / plannedPositions) * 100) / 100,
        );
  const poolLimitedPositions =
    planLimits?.maximumPoolEtb != null && Number(amount) > 0
      ? Math.floor(planLimits.maximumPoolEtb / Number(amount))
      : null;
  const maxPositions = Math.min(
    100000,
    planLimits?.participantLimit ?? 100000,
    poolLimitedPositions ?? 100000,
  );
  return { plannedPositions, maxSavingAmount, maxPositions };
}
