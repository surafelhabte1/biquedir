import i18n from "@/i18n";
import { StaticSelect } from "@/src/components/common/static-select";
import { TimeField } from "@/src/components/edir/time-field";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { z } from "zod";
import * as EqubValidation from "../../../../../../packages/validation/src/equb/index";
import { activateCycle, saveProfile } from "./setup-data";
import {
  dayLabel,
  drawModes,
  frequencies,
  frequencyLabel,
  isMoney,
  isPositiveMoney,
  isWholeNumber,
  meetingDays,
  setupLimits,
  type EqubPlanLimits,
  type EqubProfile,
  type SetupScope,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type GeneralValues = {
  contributionAmount: string;
  frequencyCode: string;
  frequencyIntervalDays: string;
  drawMode: string;
  hospitalityContribution: string;
  memberCapacity: string;
  meetingDay: string;
  meetingTime: string;
  venue: string;
  paymentDeadlineHours: string;
  guarantorRequired: string;
  bankAccountInfo: string;
};

const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep this under ${max} characters.`);

function generalSchema(planLimits?: EqubPlanLimits) {
  return z
    .object({
      contributionAmount: z
        .string()
        .trim()
        .refine(
          isPositiveMoney,
          translateKey(en.edir.contributions.enterAnAmountGreaterThanZero),
        ),
      frequencyCode: z
        .string()
        .min(1, translateKey(en.equb.setup.selectASavingFrequency)),
      frequencyIntervalDays: z.string().trim(),
      drawMode: z.string(),
      hospitalityContribution: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || isPositiveMoney(v),
          translateKey(en.edir.contributions.enterAValidAmount),
        ),
      memberCapacity: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || (isWholeNumber(v) && Number(v) >= 1),
          translateKey(en.equb.setup.enterAWholeNumberOfAtLeast1),
        ),
      meetingDay: z.string(),
      meetingTime: z.string(),
      venue: optionalText(300),
      paymentDeadlineHours: z
        .string()
        .trim()
        .refine(
          (v) => v === "" || (isWholeNumber(v) && Number(v) <= 720),
          translateKey(en.equb.setup.enter0To720Hours),
        ),
      guarantorRequired: z.string(),
      bankAccountInfo: optionalText(500),
    })
    .superRefine((values, context) => {
      if (values.frequencyCode === "CUSTOM") {
        const days = values.frequencyIntervalDays;
        if (!isWholeNumber(days) || Number(days) < 1 || Number(days) > 100000) {
          context.addIssue({
            code: "custom",
            path: ["frequencyIntervalDays"],
            message: translateKey(en.equb.setup.enterTheIntervalInDaysAtLeast1),
          });
        }
      }
      const limits = setupLimits(
        planLimits,
        values.contributionAmount,
        values.memberCapacity,
      );
      if (
        isMoney(values.contributionAmount) &&
        Number(values.contributionAmount) > limits.maxSavingAmount
      ) {
        context.addIssue({
          code: "custom",
          path: ["contributionAmount"],
          message: i18n.t(
            translateKey(en.equb.theMaximumIsETBValueForValuePlannedValue),
            {
              value0: limits.maxSavingAmount.toFixed(2),
              value1: limits.plannedPositions,
              value2: limits.plannedPositions === 1 ? "position" : "positions",
            },
          ),
        });
      }
      if (
        values.memberCapacity &&
        Number(values.memberCapacity) > limits.maxPositions
      ) {
        context.addIssue({
          code: "custom",
          path: ["memberCapacity"],
          message: i18n.t(
            translateKey(en.equb.thisPlanAllowsUpToValuePositions),
            { value0: limits.maxPositions.toLocaleString() },
          ),
        });
      }
    });
}

const toNumber = (value: string) =>
  value.trim() ? Number(value.trim()) : null;
const toText = (value: string) => value.trim() || null;

function profilePayload(values: GeneralValues) {
  return {
    contributionAmount: values.contributionAmount.trim(),
    frequencyCode: values.frequencyCode,
    frequencyIntervalDays:
      values.frequencyCode === "CUSTOM"
        ? Number(values.frequencyIntervalDays)
        : null,
    hospitalityContribution: toText(values.hospitalityContribution),
    memberCapacity: toNumber(values.memberCapacity),
    meetingDay: toText(values.meetingDay),
    meetingTime: toText(values.meetingTime),
    venue: toText(values.venue),
    paymentDeadlineHours: toNumber(values.paymentDeadlineHours),
    bankAccountInfo: toText(values.bankAccountInfo),
    guarantorRequired: values.guarantorRequired === "true",
    drawMode: values.drawMode === "UPFRONT" ? "UPFRONT" : "PER_ROUND",
  };
}

export function GeneralSettingsForm({
  scope,
  profile,
  cycleId,
  cycleStatus,
  allowedFrequencies,
  planLimits,
  onDone,
}: {
  scope: SetupScope;
  profile: EqubProfile;
  cycleId?: string;
  cycleStatus?: string;
  allowedFrequencies?: string[];
  planLimits?: EqubPlanLimits;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const startsCycle = cycleStatus === "READY" && Boolean(cycleId);
  const schema = useMemo(() => generalSchema(planLimits), [planLimits]);

  // The plan may restrict frequencies; keep a saved one that is no longer
  // allowed visible so the form does not silently change it.
  const frequencyOptions = useMemo(() => {
    const allowed = allowedFrequencies?.length
      ? frequencies.filter((f) => allowedFrequencies.includes(f.value))
      : frequencies;
    const current = profile.frequencyCode;
    return current && !allowed.some((f) => f.value === current)
      ? [
          {
            value: current,
            label: `${frequencyLabel(current)} (not allowed by plan)`,
          },
          ...allowed,
        ]
      : allowed;
  }, [allowedFrequencies, profile.frequencyCode]);

  const fields: FieldConfig<GeneralValues>[] = [
    {
      name: "contributionAmount",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.savingPerRoundEtb),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "frequencyCode",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.historyscreentsx.savingFrequency),
        placeholder: translateKey(en.equb.setup.selectFrequency),
        options: frequencyOptions,
      },
    },
    {
      name: "frequencyIntervalDays",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.customIntervalDays),
        mode: textInputMode.OUTLINE,
        keyboardType: "number-pad",
      },
      dependsOn: "frequencyCode",
      showIf: (code) => code === "CUSTOM",
    },
    {
      name: "drawMode",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.setup.drawStyle),
        placeholder: translateKey(en.equb.setup.selectDrawStyle),
        options: drawModes,
      },
    },
    {
      name: "hospitalityContribution",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.additionalContributionEtbOptional),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "memberCapacity",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.maxPositionsOptional),
        mode: textInputMode.OUTLINE,
        keyboardType: "number-pad",
      },
    },
    {
      name: "meetingDay",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.setup.meetingDayOptional),
        placeholder: translateKey(en.common.notSet),
        options: [
          { value: "", label: translateKey(en.common.notSet) },
          ...meetingDays.map((d) => ({ value: d, label: dayLabel(d) })),
        ],
      },
    },
    {
      name: "meetingTime",
      element: TimeField,
      props: { label: translateKey(en.equb.setup.meetingTimeOptional) },
    },
    {
      name: "venue",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.venueOptional),
        mode: textInputMode.OUTLINE,
        maxLength: 300,
      },
    },
    {
      name: "paymentDeadlineHours",
      element: TextInput,
      props: {
        label: translateKey(
          en.equb.setup.paymentDeadlineHoursBeforeDrawOptional,
        ),
        mode: textInputMode.OUTLINE,
        keyboardType: "number-pad",
      },
    },
    {
      name: "guarantorRequired",
      element: StaticSelect,
      props: {
        label: translateKey(en.equb.setup.guarantorRequired),
        placeholder: translateKey(en.common.select, "common.select"),
        options: [
          {
            value: "false",
            label: translateKey(en.equb.setup.no, "equb.setup.no"),
          },
          {
            value: "true",
            label: translateKey(en.equb.setup.yes, "equb.setup.yes"),
          },
        ],
      },
    },
    {
      name: "bankAccountInfo",
      element: TextInput,
      props: {
        label: translateKey(en.equb.setup.bankAccountOptional),
        mode: textInputMode.OUTLINE,
        maxLength: 500,
        placeholder: translateKey(en.equb.setup.jointAccountNumber),
      },
    },
  ];

  async function save(values: GeneralValues) {
    setError("");
    const parsed = EqubValidation.UpdateWorkspaceProfileSchema.safeParse(
      profilePayload(values),
    );
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Review the settings and try again.",
      );
      return;
    }
    setSaving(true);
    try {
      await saveProfile(scope, parsed.data);
      // Starting a new cycle: saving its setup activates it, as on the web.
      if (startsCycle && cycleId) await activateCycle(scope, cycleId);
      Toast.show({
        type: "success",
        text1: startsCycle
          ? "Settings saved and cycle started."
          : "Settings saved.",
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<GeneralValues>
      headerTitle={translateKey(en.equb.setup.generalSettings)}
      defaultValues={{
        contributionAmount: profile.contributionAmount ?? "",
        frequencyCode: profile.frequencyCode ?? "",
        frequencyIntervalDays: profile.frequencyIntervalDays
          ? String(profile.frequencyIntervalDays)
          : "",
        drawMode: profile.drawMode ?? "PER_ROUND",
        hospitalityContribution: profile.hospitalityContribution ?? "",
        memberCapacity:
          profile.memberCapacity == null ? "" : String(profile.memberCapacity),
        meetingDay: profile.meetingDay ?? "",
        meetingTime: profile.meetingTime ?? "",
        venue: profile.venue ?? "",
        paymentDeadlineHours:
          profile.paymentDeadlineHours == null
            ? ""
            : String(profile.paymentDeadlineHours),
        guarantorRequired: profile.guarantorRequired ? "true" : "false",
        bankAccountInfo: profile.bankAccountInfo ?? "",
      }}
      schema={schema}
      fields={fields}
      buttonTitle={translateKey(en.edir.member.save, "edir.member.save")}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <Text
          disableTranslation
          className="rounded-xl p-3 text-sm"
          style={{
            backgroundColor: colors.surfaceVariant,
            color: colors.onSurfaceVariant,
          }}
        >
          {startsCycle
            ? translateKey(
                en.equb.setup
                  .thisCycleHasNotStartedYetSavingTheseSettingsStartsIt,
              )
            : translateKey(
                en.equb.setup
                  .eachRoundDrawAWinnerEveryRoundAllAtOnceDrawTheWholeOrderOnDayOne,
              )}
        </Text>
      }
      bottomElement={
        error ? (
          <View>
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          </View>
        ) : undefined
      }
    />
  );
}
