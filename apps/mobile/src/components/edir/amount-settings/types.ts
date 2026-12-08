// Edir amount settings - mirrors apps/web/src/features/edir/financial-amount-settings.tsx.
import type {
  ContributionInterval,
  ContributionSchedule,
} from "../../../../../../packages/contracts/src/edir";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

export type { ContributionInterval, ContributionSchedule };

export type ObligationKey = "PENALTY" | "ACCIDENT" | "DONATION" | "EVENT";
export type PenaltyKey = "MEETING_ABSENCE" | "LATE_CONTRIBUTION";
export type SupportKey =
  | "HEAD_OF_HOUSEHOLD"
  | "SPOUSE"
  | "CHILD"
  | "FATHER"
  | "MOTHER";

export type CustomAmount = { id: string; name: string; amount: string };
export type CustomAmountGroup = "obligation" | "support";

export type FixedAmountSettings = {
  contributionAmount?: string;
  obligationAmounts: Record<ObligationKey, string>;
  penaltyAmounts: Record<PenaltyKey, string>;
  supportAmounts: Record<SupportKey, string>;
  customObligationAmounts: CustomAmount[];
  customSupportAmounts: CustomAmount[];
};

export type AmountSection = "obligations" | "penalties" | "support";
export type AmountSettingsFormSection = AmountSection | "schedule";

export const emptyAmountSettings: FixedAmountSettings = {
  obligationAmounts: { PENALTY: "", ACCIDENT: "", DONATION: "", EVENT: "" },
  penaltyAmounts: { MEETING_ABSENCE: "", LATE_CONTRIBUTION: "" },
  supportAmounts: {
    HEAD_OF_HOUSEHOLD: "",
    SPOUSE: "",
    CHILD: "",
    FATHER: "",
    MOTHER: "",
  },
  customObligationAmounts: [],
  customSupportAmounts: [],
};

type SectionDefinition = {
  title: string;
  description: string;
  amountsKey: "obligationAmounts" | "penaltyAmounts" | "supportAmounts";
  fields: { key: string; label: string }[];
  customKey?: "customObligationAmounts" | "customSupportAmounts";
  customGroup?: CustomAmountGroup;
};

// Display order follows the web page: Obligations, Member support, Penalties.
export const amountSections: Record<AmountSection, SectionDefinition> = {
  obligations: {
    title: i18n.t(translateKey(en.common.obligations)),
    description: i18n.t(
      translateKey(
        en.edir.amountsettings.defaultAmountsUsedWhenChargingOneOffObligations,
      ),
    ),
    amountsKey: "obligationAmounts",
    fields: [
      { key: "PENALTY", label: i18n.t(translateKey(en.edir.penaltyFee)) },
      {
        key: "ACCIDENT",
        label: i18n.t(
          translateKey(
            en.edir.amountsettings.accidentRelated,
            "edir.amountsettings.accidentRelated",
          ),
        ),
      },
      {
        key: "DONATION",
        label: i18n.t(
          translateKey(
            en.edir.amountsettings.donation,
            "edir.amountsettings.donation",
          ),
        ),
      },
      {
        key: "EVENT",
        label: i18n.t(translateKey(en.edir.amountsettings.event)),
      },
    ],
    customKey: "customObligationAmounts",
    customGroup: "obligation",
  },
  support: {
    title: i18n.t(translateKey(en.audit.recordTypes.memberSupport)),
    description: i18n.t(
      translateKey(
        en.edir.amountsettings.supportPaidOutToMembersByFamilyRelationship,
      ),
    ),
    amountsKey: "supportAmounts",
    fields: [
      {
        key: "HEAD_OF_HOUSEHOLD",
        label: i18n.t(translateKey(en.edir.amountsettings.headOfHousehold)),
      },
      {
        key: "SPOUSE",
        label: i18n.t(
          translateKey(en.edir.member.spouse, "edir.member.spouse"),
        ),
      },
      {
        key: "CHILD",
        label: i18n.t(translateKey(en.edir.member.child, "edir.member.child")),
      },
      {
        key: "FATHER",
        label: i18n.t(
          translateKey(en.edir.member.father, "edir.member.father"),
        ),
      },
      {
        key: "MOTHER",
        label: i18n.t(
          translateKey(en.edir.member.mother, "edir.member.mother"),
        ),
      },
    ],
    customKey: "customSupportAmounts",
    customGroup: "support",
  },
  penalties: {
    title: i18n.t(translateKey(en.common.penalties)),
    description: i18n.t(
      translateKey(
        en.edir.amountsettings.finesAppliedForMissedMeetingsAndLatePayments,
      ),
    ),
    amountsKey: "penaltyAmounts",
    fields: [
      {
        key: "MEETING_ABSENCE",
        label: i18n.t(translateKey(en.edir.amountsettings.absentFromMeeting)),
      },
      {
        key: "LATE_CONTRIBUTION",
        label: i18n.t(translateKey(en.edir.contributions.lateContribution)),
      },
    ],
  },
};

export const amountSectionOrder: AmountSection[] = [
  "obligations",
  "support",
  "penalties",
];

export const intervalOptions: { value: ContributionInterval; label: string }[] =
  [
    {
      value: "WEEKLY",
      label: i18n.t(
        translateKey(
          en.edir.amountsettings.weekly,
          "edir.amountsettings.weekly",
        ),
      ),
    },
    {
      value: "MONTHLY",
      label: i18n.t(
        translateKey(
          en.edir.amountsettings.monthly,
          "edir.amountsettings.monthly",
        ),
      ),
    },
    {
      value: "QUARTERLY",
      label: i18n.t(
        translateKey(
          en.edir.amountsettings.quarterly,
          "edir.amountsettings.quarterly",
        ),
      ),
    },
    {
      value: "YEARLY",
      label: i18n.t(
        translateKey(
          en.edir.amountsettings.yearly,
          "edir.amountsettings.yearly",
        ),
      ),
    },
    {
      value: "CUSTOM",
      label: i18n.t(translateKey(en.edir.amountsettings.customInterval)),
    },
  ];

export function intervalLabel(schedule: ContributionSchedule) {
  if (schedule.interval === "CUSTOM") {
    return `Every ${schedule.customIntervalDays ?? 1} days`;
  }
  return (
    intervalOptions.find((option) => option.value === schedule.interval)
      ?.label ?? schedule.interval
  );
}

// Same rule as packages/validation positiveMoney.
export const positiveMoneyPattern = /^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/;
export const isPositiveMoney = (value: string) =>
  positiveMoneyPattern.test(value) && Number(value) > 0;

export function formatEtb(value?: string | null) {
  if (!value) return "Not set";
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return value;
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency: "ETB",
  }).format(parsed);
}

export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function nextDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  date.setDate(date.getDate() + 1);
  return localDate(date);
}

// First payment may be on the effective date, except when the schedule
// starts today - then it is tomorrow at the earliest (as on the web).
export function firstDueMin(effectiveFrom: string, today = localDate()) {
  return effectiveFrom === today ? nextDate(today) : effectiveFrom;
}

// Custom type ids must be UUIDs (validated server side).
export function uuid() {
  const bytes = new Uint8Array(16);
  const cryptoApi = (globalThis as { crypto?: Crypto }).crypto;
  if (cryptoApi?.getRandomValues) cryptoApi.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

export const amountSettingsPath = (tenantId: string, workspaceId: string) =>
  `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}`;
