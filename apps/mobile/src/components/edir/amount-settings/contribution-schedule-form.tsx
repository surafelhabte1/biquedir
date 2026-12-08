import { StaticSelect } from "@/src/components/common/static-select";
import { DateField } from "@/src/components/edir/date-field";
import { TimeField } from "@/src/components/edir/time-field";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useState } from "react";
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
      const dueMin = firstDueMin(value.effectiveFrom, today);
      if (value.firstDueDate && value.firstDueDate < dueMin) {
        context.addIssue({
          code: "custom",
          path: ["firstDueDate"],
          message: `${translateKey(en.edir.amountsettings.theFirstPaymentMustBeOnOrAfter)} ${dueMin}.`,
        });
      }
    });
}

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

  const fields: FieldConfig<ScheduleValues>[] = [
    {
      name: "amount",
      element: TextInput,
      props: {
        label: translateKey(en.edir.amountsettings.contributionAmountEtb),
        placeholder: translateKey(en.edir.amountsettings.forExample250),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "interval",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.amountsettings.collectionInterval),
        placeholder: translateKey(en.edir.amountsettings.selectAnInterval),
        options: intervalOptions,
      },
    },
    {
      name: "customIntervalDays",
      element: TextInput,
      dependsOn: "interval",
      showIf: (interval) => interval === "CUSTOM",
      props: {
        label: translateKey(en.edir.amountsettings.repeatEveryDays),
        placeholder: "30",
        mode: textInputMode.OUTLINE,
        keyboardType: "number-pad",
      },
    },
    {
      name: "effectiveFrom",
      element: DateField,
      props: {
        label: translateKey(
          en.edir.governance.effectiveFrom,
          "edir.governance.effectiveFrom",
        ),
        minDate: today,
      },
    },
    {
      name: "firstDueDate",
      element: DateField,
      props: {
        label: translateKey(en.edir.amountsettings.firstPaymentDue),
        minDate: today,
      },
    },
    {
      name: "collectionTime",
      element: TimeField,
      props: { label: translateKey(en.edir.amountsettings.collectionTime) },
    },
  ];

  async function save(values: ScheduleValues) {
    setError("");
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
      headerTitle={translateKey(en.edir.contributions.regularContributions)}
      defaultValues={initialValues(schedule, today)}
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
        error ? (
          <Text disableTranslation style={{ color: colors.error }}>
            {error}
          </Text>
        ) : undefined
      }
    />
  );
}
