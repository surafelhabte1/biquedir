import { DateField } from "@/src/components/edir/date-field";
import { TimeField } from "@/src/components/edir/time-field";
import {
  FormWrapper,
  type FieldConfig,
  type FormWrapperRef,
} from "@/src/components/forms/form-wrapper";
import { Banner } from "@/src/components/ui/design-kit";
import i18n from "@/i18n";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useMemo, useRef, useState } from "react";
import { useTheme } from "react-native-paper";
import { z } from "zod";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import {
  saveContributionSchedule,
  type AmountSettingsScope,
} from "./amount-settings-data";
import {
  firstDueMin,
  intervalOptions,
  isPositiveMoney,
  localDate,
  type ContributionInterval,
  type ContributionSchedule,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type ScheduleValues = {
  amount: string;
  interval: ContributionInterval;
  customIntervalDays: string;
  effectiveFrom: string;
  firstDueDate: string;
  collectionTime: string;
};

function scheduleSchema(today: string) {
  return z
    .object({
      amount: z
        .string()
        .trim()
        .refine(
          isPositiveMoney,
          translateKey(en.edir.contributions.enterAnAmountGreaterThanZero),
        ),
      interval: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"]),
      customIntervalDays: z.string().trim(),
      effectiveFrom: z
        .string()
        .min(1, translateKey(en.edir.amountsettings.chooseTheEffectiveDate)),
      firstDueDate: z
        .string()
        .min(1, translateKey(en.edir.amountsettings.chooseTheFirstPaymentDate)),
      collectionTime: z
        .string()
        .regex(
          /^([01]\d|2[0-3]):[0-5]\d$/,
          translateKey(en.edir.amountsettings.chooseACollectionTime),
        ),
    })
    .superRefine((value, context) => {
      if (value.interval === "CUSTOM") {
        const days = Number(value.customIntervalDays);
        if (!Number.isInteger(days) || days < 1 || days > 3650) {
          context.addIssue({
            code: "custom",
            path: ["customIntervalDays"],
            message: translateKey(
              en.edir.amountsettings.enterAWholeNumberOfDaysBetween1And3650,
            ),
          });
        }
      }
      if (value.effectiveFrom && value.effectiveFrom < today) {
        context.addIssue({
          code: "custom",
          path: ["effectiveFrom"],
          message: translateKey(
            en.edir.amountsettings.theEffectiveDateCannotBeInThePast,
          ),
        });
      }
      // The first-payment check lives in the date row (firstDueMessage),
      // since that date isn't a bound field of its own here.
    });
}

function firstDueMessage(
  effectiveFrom: string,
  firstDueDate: string,
  today: string,
) {
  if (!firstDueDate) {
    return translateKey(en.edir.amountsettings.chooseTheFirstPaymentDate);
  }
  const dueMin = firstDueMin(effectiveFrom, today);
  return firstDueDate < dueMin
    ? `${i18n.t(translateKey(en.edir.amountsettings.theFirstPaymentMustBeOnOrAfter))} ${dueMin}.`
    : undefined;
}

function AmountField({
  value,
  onChangeText,
  error,
  errorMessage,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <TextInput
        label={translateKey(en.edir.amountsettings.contributionAmountEtb)}
        mode={textInputMode.OUTLINE}
        keyboardType="decimal-pad"
        value={value}
        onChangeText={onChangeText}
        error={error}
        errorMessage={errorMessage}
      />
      {!error ? (
        <Text
          disableTranslation
          style={[formStyles.helper, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(translateKey(en.edir.amountsettings.forExample250))}
        </Text>
      ) : null}
    </View>
  );
}

function IntervalSegment({
  value,
  onChangeText,
}: {
  value?: ContributionInterval;
  onChangeText?: (value: ContributionInterval) => void;
}) {
  const { colors, dark } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text
        disableTranslation
        style={[formStyles.label, { color: colors.onSurface }]}
      >
        {i18n.t(translateKey(en.edir.amountsettings.collectionInterval))}
      </Text>
      <View
        style={[
          formStyles.track,
          { backgroundColor: dark ? colors.surfaceVariant : "#E3ECF2" },
        ]}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={formStyles.trackContent}
        >
          {intervalOptions.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => onChangeText?.(option.value)}
                style={[
                  formStyles.trackItem,
                  selected && [
                    formStyles.trackItemSelected,
                    { backgroundColor: colors.surface },
                  ],
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    formStyles.trackText,
                    {
                      color: selected
                        ? colors.primary
                        : colors.onSurfaceVariant,
                      fontFamily: selected
                        ? "PlusJakartaSansBold"
                        : "PlusJakartaSansSemiBold",
                    },
                  ]}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    </View>
  );
}

// Effective-from (bound field) beside the first payment date, which is
// written to `firstDueDate` through the form ref.
function ScheduleDatesField({
  value,
  onChangeText,
  error,
  errorMessage,
  today,
  firstDueDate,
  onFirstDueChange,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  today: string;
  firstDueDate: string;
  onFirstDueChange: (value: string) => void;
}) {
  const { colors } = useTheme();
  const dueMessage = firstDueMessage(value ?? "", firstDueDate, today);
  return (
    <View style={{ gap: 4 }}>
      <View style={formStyles.row}>
        <View style={formStyles.cell}>
          <DateField
            compact
            label={translateKey(
              en.edir.governance.effectiveFrom,
              "edir.governance.effectiveFrom",
            )}
            value={value}
            minDate={today}
            onChangeText={onChangeText}
            error={error}
          />
        </View>
        <View style={formStyles.cell}>
          <DateField
            compact
            label={translateKey(en.edir.amountsettings.firstPaymentDue)}
            value={firstDueDate}
            minDate={firstDueMin(value ?? today, today)}
            onChangeText={onFirstDueChange}
            error={Boolean(dueMessage)}
          />
        </View>
      </View>
      {[error ? errorMessage : undefined, dueMessage]
        .filter(Boolean)
        .map((message) => (
          <Text
            key={message}
            disableTranslation
            style={[formStyles.helper, { color: colors.error }]}
          >
            {i18n.t(message!)}
          </Text>
        ))}
    </View>
  );
}

const formStyles = StyleSheet.create({
  label: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  helper: { fontSize: scale(11) },
  track: { borderRadius: 13, padding: 4 },
  trackContent: { flexGrow: 1, gap: 4 },
  trackItem: {
    flexGrow: 1,
    minHeight: 38,
    minWidth: 84,
    borderRadius: 10,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  trackItemSelected: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  trackText: { fontSize: scale(12.5) },
  row: { flexDirection: "row", gap: 10 },
  cell: { flex: 1, minWidth: 0 },
});

function initialValues(
  schedule: ContributionSchedule | null,
  today: string,
): ScheduleValues {
  const effectiveFrom =
    schedule?.effectiveFrom && schedule.effectiveFrom > today
      ? schedule.effectiveFrom
      : today;
  const dueMin = firstDueMin(effectiveFrom, today);
  return {
    amount: schedule?.amount ?? "",
    interval: schedule?.interval ?? "MONTHLY",
    customIntervalDays:
      schedule?.interval === "CUSTOM"
        ? String(schedule.customIntervalDays ?? 30)
        : "30",
    effectiveFrom,
    firstDueDate:
      schedule?.firstDueDate && schedule.firstDueDate >= dueMin
        ? schedule.firstDueDate
        : dueMin,
    collectionTime: schedule?.collectionTime ?? "09:00",
  };
}

export function ContributionScheduleForm({
  scope,
  schedule,
  onDone,
}: {
  scope: AmountSettingsScope;
  schedule: ContributionSchedule | null;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const today = localDate();
  const formRef = useRef<FormWrapperRef<ScheduleValues>>(null);
  const defaults = useMemo(
    () => initialValues(schedule, today),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schedule],
  );
  const [firstDueDate, setFirstDueDate] = useState(defaults.firstDueDate);

  const fields: FieldConfig<ScheduleValues>[] = [
    { name: "amount", className: "mb-3", element: AmountField, props: {} },
    {
      name: "interval",
      className: "mb-3",
      element: IntervalSegment,
      props: {},
    },
    {
      name: "customIntervalDays",
      className: "mb-3",
      element: TextInput,
      disabledDependsOn: "interval",
      disabledIf: (interval) => interval !== "CUSTOM",
      props: {
        label: translateKey(en.edir.amountsettings.repeatEveryDays),
        placeholder: translateKey(
          en.edir.amountsettings.onlyForCustomIntervals,
        ),
        mode: textInputMode.OUTLINE,
        keyboardType: "number-pad",
      },
    },
    {
      name: "effectiveFrom",
      className: "mb-3",
      element: ScheduleDatesField,
      props: {
        today,
        firstDueDate,
        onFirstDueChange: (date: string) => {
          setFirstDueDate(date);
          formRef.current?.setValue("firstDueDate", date);
        },
      },
    },
    {
      name: "collectionTime",
      className: "mb-3",
      element: TimeField,
      props: {
        compact: true,
        label: translateKey(en.edir.amountsettings.collectionTime),
      },
    },
  ];

  async function save(values: ScheduleValues) {
    setError("");
    // Shown under the dates already.
    if (firstDueMessage(values.effectiveFrom, values.firstDueDate, today))
      return;
    const parsed = EdirValidation.ContributionSchedule.safeParse({
      amount: values.amount.trim(),
      currency: "ETB",
      interval: values.interval,
      customIntervalDays:
        values.interval === "CUSTOM" ? Number(values.customIntervalDays) : null,
      effectiveFrom: values.effectiveFrom,
      firstDueDate: values.firstDueDate,
      collectionTime: values.collectionTime,
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          translateKey(en.edir.amountsettings.reviewTheScheduleDetails),
      );
      return;
    }
    setSaving(true);
    try {
      await saveContributionSchedule(scope, parsed.data);
      Toast.show({
        type: "success",
        text1: translateKey(
          en.edir.amountsettings.regularContributionScheduleSaved,
        ),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<ScheduleValues>
      ref={formRef}
      headerTitle={translateKey(en.edir.contributions.regularContributions)}
      backInHeader
      backgroundColor={colors.background}
      defaultValues={defaults}
      schema={scheduleSchema(today)}
      fields={fields}
      buttonTitle={
        schedule
          ? translateKey(en.edir.amountsettings.saveSchedule)
          : translateKey(en.edir.amountsettings.setContributionSchedule)
      }
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      bottomElement={
        <View style={{ gap: 8 }}>
          <Banner
            message={i18n.t(
              translateKey(en.edir.amountsettings.scheduleEffectiveNotice),
            )}
          />
          {error ? (
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          ) : null}
        </View>
      }
    />
  );
}
