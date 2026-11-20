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
        .refine(isPositiveMoney, "Enter an amount greater than zero."),
      interval: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY", "CUSTOM"]),
      customIntervalDays: z.string().trim(),
      effectiveFrom: z.string().min(1, "Choose the effective date."),
      firstDueDate: z.string().min(1, "Choose the first payment date."),
      collectionTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a collection time."),
    })
    .superRefine((value, context) => {
      if (value.interval === "CUSTOM") {
        const days = Number(value.customIntervalDays);
        if (!Number.isInteger(days) || days < 1 || days > 3650) {
          context.addIssue({
            code: "custom",
            path: ["customIntervalDays"],
            message: "Enter a whole number of days between 1 and 3650.",
          });
        }
      }
      if (value.effectiveFrom && value.effectiveFrom < today) {
        context.addIssue({
          code: "custom",
          path: ["effectiveFrom"],
          message: "The effective date cannot be in the past.",
        });
      }
      const dueMin = firstDueMin(value.effectiveFrom, today);
      if (value.firstDueDate && value.firstDueDate < dueMin) {
        context.addIssue({
          code: "custom",
          path: ["firstDueDate"],
          message: `The first payment must be on or after ${dueMin}.`,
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
        label: "Contribution amount (ETB)",
        placeholder: "For example, 250",
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "interval",
      element: StaticSelect,
      props: {
        label: "Collection interval",
        placeholder: "Select an interval",
        options: intervalOptions,
      },
    },
    {
      name: "customIntervalDays",
      element: TextInput,
      dependsOn: "interval",
      showIf: (interval) => interval === "CUSTOM",
      props: {
        label: "Repeat every (days)",
        placeholder: "30",
        mode: textInputMode.OUTLINE,
        keyboardType: "number-pad",
      },
    },
    {
      name: "effectiveFrom",
      element: DateField,
      props: { label: "Effective from", minDate: today },
    },
    {
      name: "firstDueDate",
      element: DateField,
      props: { label: "First payment due", minDate: today },
    },
    {
      name: "collectionTime",
      element: TimeField,
      props: { label: "Collection time" },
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
      setError(parsed.error.issues[0]?.message ?? "Review the schedule details.");
      return;
    }
    setSaving(true);
    try {
      await saveContributionSchedule(scope, parsed.data);
      Toast.show({
        type: "success",
        text1: "Regular contribution schedule saved.",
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
      headerTitle="Regular contributions"
      defaultValues={initialValues(schedule, today)}
      schema={scheduleSchema(today)}
      fields={fields}
      buttonTitle={schedule ? "Save schedule" : "Set contribution schedule"}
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
