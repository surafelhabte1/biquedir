// Equb setup - mirrors apps/web/src/features/equb/equb-settings.tsx.
import type {
  EqubCycle,
  EqubFeeType,
  EqubFinancialAmountSettings,
  EqubPenaltyReason,
  EqubWorkspace,
} from "../../../../../../packages/contracts/src/equb";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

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
  { value: "WEEKLY", label: translateKey(en.common.weekly, "common.weekly") },
  { value: "BIWEEKLY", label: translateKey(en.equb.setup.every2Weeks) },
  { value: "TRIWEEKLY", label: translateKey(en.equb.setup.every3Weeks) },
  {
    value: "MONTHLY",
    label: translateKey(en.common.monthly, "common.monthly"),
  },
  { value: "BIMONTHLY", label: translateKey(en.equb.setup.every2Months) },
  { value: "QUARTERLY", label: translateKey(en.equb.setup.every3Months) },
  {
    value: "CUSTOM",
    label: translateKey(en.edir.amountsettings.customInterval),
  },
];

export const officerRoleCodes = [
  "CHAIRPERSON",
  "SECRETARY",
  "COLLECTOR",
] as const;
export type OfficerRole = (typeof officerRoleCodes)[number];

export const officerRoleOptions = [
  {
    value: "CHAIRPERSON",
    label: translateKey(en.equb.setup.chairperson),
  },
  { value: "SECRETARY", label: translateKey(en.equb.setup.secretary) },
  { value: "COLLECTOR", label: translateKey(en.equb.setup.collector) },
] as const satisfies readonly { value: OfficerRole; label: string }[];

export function isOfficerRole(value: string): value is OfficerRole {
  return officerRoleCodes.some((role) => role === value);
}

export const officerRoleLabel = (value: string) =>
  officerRoleOptions.find((role) => role.value === value)?.label ?? value;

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
  { value: "PER_ROUND", label: translateKey(en.equb.setup.eachRound) },
  { value: "UPFRONT", label: translateKey(en.equb.setup.allAtOnceDayOne) },
];

export const drawModeLabel = (mode?: string) =>
  mode === "UPFRONT" ? "All at once (day one)" : "Each round";

// A finished cycle is read-only, as on the web.
const finishedStatuses = [
  "COMPLETED",
  "CLOSED",
  "CANCELLED",
  "ARCHIVED",
  "FINISHED",
];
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
    title: i18n.t(translateKey(en.equb.setup.penaltyAmounts)),
    description: i18n.t(
      translateKey(en.equb.setup.defaultAmountsUsedWhenPenalizingMembers),
    ),
    amountsKey: "penaltyAmounts",
    customKey: "customPenaltyAmounts",
    customGroup: "penalty",
    fields: [
      {
        key: "LATE_PAYMENT",
        label: i18n.t(translateKey(en.edir.contributions.latePayment)),
      },
      {
        key: "MISSED_ROUND",
        label: i18n.t(translateKey(en.equb.setup.missedRound)),
      },
      {
        key: "PARTIAL_PAYMENT",
        label: i18n.t(translateKey(en.equb.setup.partialPayment)),
      },
      {
        key: "ABSENCE",
        label: i18n.t(translateKey(en.equb.setup.absenceFromDraw)),
      },
      {
        key: "OTHER",
        label: i18n.t(translateKey(en.common.other, "common.other")),
      },
    ],
  },
  fees: {
    title: i18n.t(translateKey(en.equb.setup.feeAmounts)),
    description: i18n.t(
      translateKey(en.equb.setup.defaultAmountsUsedWhenChargingFees),
    ),
    amountsKey: "feeAmounts",
    customKey: "customFeeAmounts",
    customGroup: "fee",
    fields: [
      {
        key: "REGISTRATION",
        label: i18n.t(translateKey(en.equb.setup.registrationFee)),
      },
      {
        key: "ROUND_SALE",
        label: i18n.t(translateKey(en.equb.setup.roundSalePrice)),
      },
      {
        key: "OTHER",
        label: i18n.t(translateKey(en.common.other, "common.other")),
      },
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
          Math.floor((planLimits.maximumPoolEtb / plannedPositions) * 100) /
            100,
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
