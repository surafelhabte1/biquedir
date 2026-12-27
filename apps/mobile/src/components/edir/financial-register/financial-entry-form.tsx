import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import {
  FormWrapper,
  type FieldConfig,
  type FormWrapperRef,
} from "@/src/components/forms/form-wrapper";
import { DateField } from "@/src/components/edir/date-field";
import { PaymentMethodSegment } from "@/src/components/edir/contributions/payment-method-segment";
import {
  addisDateTimeIso,
  localDate,
} from "@/src/components/edir/contributions/types";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { FinancialEntryCreate } from "../../../../../../packages/validation/src/edir";
import { PaymentMethodValues } from "../../../../../../packages/validation/src/finance";
import type {
  FinancialDirection,
  FinancialRegisterEntry,
} from "../../common/financial-register/types";
import { useCallback, useRef, useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { TrendingDown, TrendingUp } from "lucide-react-native";
import i18n from "@/i18n";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { isAxiosError } from "axios";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";

type EntryFormValues = {
  direction: FinancialDirection;
  category: string;
  paymentMethod: (typeof PaymentMethodValues)[number];
  evidenceFileId: string | null;
  description: string;
  amount: string;
  occurredAt: string;
  reference: string;
};

const entryFormSchema = z
  .preprocess((input) => {
    if (typeof input !== "object" || input === null || Array.isArray(input)) {
      return input;
    }
    const values = input as Record<string, unknown>;
    return {
      ...values,
      evidenceFileId: values.evidenceFileId || null,
    };
  }, FinancialEntryCreate)
  .superRefine((entry, context) => {
    // Mobile/Branch transfers must carry the transaction reference.
    if (entry.paymentMethod !== "CASH" && !entry.reference?.trim()) {
      context.addIssue({
        code: "custom",
        path: ["reference"],
        message: translateKey(en.edir.contributions.transactionIdRequired),
      });
    }
  });

function FinancialEvidenceUpload({
  tenantId,
  value,
  onChangeText,
  error,
  errorMessage,
  onUploadingChange,
}: {
  tenantId: string;
  onUploadingChange?: (uploading: boolean) => void;
  value?: string | null;
  onChangeText?: (value: string | null) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  return (
    <EvidenceUploadField
      tenantId={tenantId}
      onUploadingChange={onUploadingChange}
      value={value ?? undefined}
      onChangeText={(fileId) => onChangeText?.(fileId || null)}
      error={error}
      errorMessage={errorMessage}
    />
  );
}

function addisTime(date = new Date()) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Addis_Ababa",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

// Picked date at the current Addis time of day (the old field defaulted to now).
function occurredAtFor(date: string) {
  return addisDateTimeIso(date, addisTime()) || new Date().toISOString();
}

function DirectionSegment({
  value,
  onChangeText,
}: {
  value?: FinancialDirection;
  onChangeText?: (value: FinancialDirection) => void;
}) {
  const { colors, dark } = useTheme();
  const options: {
    value: FinancialDirection;
    label: string;
    Icon: typeof TrendingUp;
  }[] = [
    {
      value: "INCOME",
      label: en.edir.financialregister.incomeTab,
      Icon: TrendingUp,
    },
    {
      value: "EXPENSE",
      label: en.edir.financialregister.expenseTab,
      Icon: TrendingDown,
    },
  ];
  return (
    <View
      accessibilityRole="radiogroup"
      style={[
        styles.track,
        { backgroundColor: dark ? colors.surfaceVariant : "#E3ECF2" },
      ]}
    >
      {options.map(({ value: option, label, Icon }) => {
        const selected = option === value;
        const color = selected ? colors.primary : colors.onSurfaceVariant;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onChangeText?.(option)}
            style={[
              styles.trackItem,
              selected && [
                styles.trackItemSelected,
                { backgroundColor: colors.surface },
              ],
            ]}
          >
            <Icon size={scale(15)} color={color} />
            <Text
              disableTranslation
              style={[
                styles.trackText,
                {
                  color,
                  fontFamily: selected
                    ? "PlusJakartaSansBold"
                    : "PlusJakartaSansSemiBold",
                },
              ]}
            >
              {i18n.t(translateKey(label))}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function CategoryChips({
  label,
  options,
  value,
  onChangeText,
  errorMessage,
}: {
  label: string;
  options: { value: string; label: string }[];
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <Text
        disableTranslation
        style={[styles.label, { color: colors.onSurface }]}
      >
        {i18n.t(translateKey(label))}
      </Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChangeText?.(option.value)}
              style={[
                styles.chip,
                selected
                  ? {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                    }
                  : {
                      backgroundColor: colors.surface,
                      borderColor: colors.outlineVariant,
                    },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.chipText,
                  { color: selected ? colors.onPrimary : colors.onSurface },
                ]}
              >
                {i18n.t(translateKey(option.label))}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {errorMessage ? (
        <Text
          disableTranslation
          style={[styles.error, { color: colors.error }]}
        >
          {i18n.t(translateKey(en.edir.financialregister.categoryRequired))}
        </Text>
      ) : null}
    </View>
  );
}

// Zod's defaults ("Invalid string: must match pattern…") aren't readable.
function amountMessage(value?: string) {
  const amount = (value ?? "").trim();
  if (!amount) return en.edir.financialregister.amountRequired;
  if (!/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/.test(amount)) {
    return en.edir.financialregister.amountInvalid;
  }
  if (Number(amount) <= 0) return en.edir.financialregister.amountPositive;
  return en.edir.financialregister.amountInvalid;
}

function dateMessage(date: string) {
  if (!date) return en.edir.financialregister.dateRequired;
  if (date > localDate()) return en.edir.financialregister.dateInFuture;
  return undefined;
}

// Amount (bound field) with the date beside it; the date is written to
// `occurredAt` through the form ref.
function AmountDateField({
  value,
  onChangeText,
  error,
  errorMessage,
  dateLabel,
  dateValue,
  onDateChange,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  dateLabel: string;
  dateValue: string;
  onDateChange: (value: string) => void;
}) {
  const { colors } = useTheme();
  const messages = [
    error && errorMessage ? amountMessage(value) : undefined,
    dateMessage(dateValue),
  ].filter(Boolean) as string[];
  return (
    <View style={styles.field}>
      <View style={styles.row}>
        <View style={styles.cell}>
          <TextInput
            label={translateKey(en.edir.financialregister.amountEtb)}
            mode={textInputMode.OUTLINE}
            keyboardType="decimal-pad"
            value={value}
            onChangeText={onChangeText}
            error={error}
          />
        </View>
        <View style={styles.cell}>
          <DateField
            compact
            label={dateLabel}
            value={dateValue}
            maxDate={localDate()}
            onChangeText={onDateChange}
            error={Boolean(dateMessage(dateValue))}
          />
        </View>
      </View>
      {messages.map((message) => (
        <Text
          key={message}
          disableTranslation
          style={[styles.error, { color: colors.error }]}
        >
          {i18n.t(translateKey(message))}
        </Text>
      ))}
    </View>
  );
}

// The shared schema's description rules have no messages of their own
// (zod defaults like "Too small…"); show a readable one instead.
function DescriptionField(props: ComponentProps<typeof TextArea>) {
  const { value, errorMessage } = props as {
    value?: string;
    errorMessage?: string;
  };
  const friendly = !errorMessage
    ? undefined
    : (value ?? "").trim().length < 2
      ? i18n.t(translateKey(en.edir.financialregister.descriptionTooShort))
      : i18n.t(
          translateKey(en.edir.financialregister.descriptionInvalidCharacters),
        );
  return <TextArea {...props} errorMessage={friendly} />;
}

const incomeCategories = [
  { value: "DONATION", label: en.edir.amountsettings.donation },
  { value: "GRANT", label: en.edir.financialregister.grant },
  { value: "OTHER_INCOME", label: en.edir.financialregister.otherIncome },
];
const expenseCategories = [
  { value: "BENEFIT_SUPPORT", label: en.edir.financialregister.memberSupport },
  { value: "MEETING", label: en.edir.financialregister.meeting },
  { value: "OPERATIONS", label: en.edir.financialregister.operations },
  { value: "OTHER_EXPENSE", label: en.edir.financialregister.otherExpense },
];

export function FinancialEntryForm({
  tenantId,
  workspaceId,
  direction: initialDirection,
  entry,
  onSaved,
}: {
  tenantId: string;
  workspaceId: string;
  direction: FinancialDirection;
  /** A MANUAL entry to edit; omitted to record a new one. */
  entry?: FinancialRegisterEntry;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const formRef = useRef<FormWrapperRef<EntryFormValues>>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [error, setError] = useState("");
  const [direction, setDirection] =
    useState<FinancialDirection>(initialDirection);
  const [occurredDate, setOccurredDate] = useState(
    entry ? localDate(new Date(entry.date)) : localDate(),
  );
  const categories =
    direction === "INCOME" ? incomeCategories : expenseCategories;
  const recordTitle = entry
    ? direction === "INCOME"
      ? en.edir.financialregister.editIncome
      : en.edir.financialregister.editExpense
    : direction === "INCOME"
      ? en.edir.financialregister.recordIncome
      : en.edir.financialregister.recordExpense;

  // Ref, not state: setValue below re-fires this callback synchronously,
  // before the state update lands, so a state check would loop forever.
  const directionRef = useRef<FinancialDirection>(initialDirection);
  const handleValuesChange = useCallback((values: EntryFormValues) => {
    if (!values.direction || values.direction === directionRef.current) return;
    directionRef.current = values.direction;
    setDirection(values.direction);
    // Categories differ per direction; clear the previous pick.
    formRef.current?.setValue("category", "");
  }, []);

  const fields: FieldConfig<EntryFormValues>[] = [
    // An entry can't move between income and expenses once recorded.
    ...(entry
      ? []
      : [{ name: "direction" as const, element: DirectionSegment, props: {} }]),
    {
      name: "category",
      element: CategoryChips,
      props: {
        label: translateKey(en.edir.financialregister.category),
        options: categories,
      },
    },
    {
      name: "amount",
      element: AmountDateField,
      props: {
        dateLabel: translateKey(
          direction === "INCOME"
            ? en.edir.financialregister.dateReceived
            : en.edir.financialregister.dateIncurred,
        ),
        dateValue: occurredDate,
        onDateChange: (date: string) => {
          setOccurredDate(date);
          formRef.current?.setValue("occurredAt", occurredAtFor(date));
        },
      },
    },
    {
      name: "description",
      element: DescriptionField,
      className: "mt-3",
      props: {
        label: translateKey(en.edir.financialregister.description),
        placeholder: translateKey(
          en.edir.financialregister.descriptionPlaceholder,
        ),
        mode: textInputMode.OUTLINE,
        numberOfLines: 3,
        maxLength: 500,
      },
    },
    {
      name: "paymentMethod",
      element: PaymentMethodSegment,
      className: "mt-1",
      props: { label: en.edir.financialregister.paymentMethod },
    },
    {
      name: "reference",
      element: TextInput,
      className: "mt-3",
      props: {
        label: translateKey(en.edir.financialregister.transactionReference),
        placeholder: translateKey(
          en.edir.financialregister.referencePlaceholder,
        ),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
      dependsOn: "paymentMethod",
      showIf: (value) => value !== "CASH",
    },
    {
      name: "evidenceFileId",
      element: FinancialEvidenceUpload,
      className: "mt-3",
      props: { tenantId, onUploadingChange: setUploadingEvidence },
      dependsOn: "paymentMethod",
      showIf: (value) => value !== "CASH",
    },
  ];

  async function save(values: EntryFormValues) {
    setError("");
    // Shown under the date already.
    if (dateMessage(occurredDate)) return;
    const parsed = FinancialEntryCreate.safeParse({
      ...values,
      evidenceFileId: values.evidenceFileId || null,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(
        issue?.path[0] === "occurredAt"
          ? t(translateKey(en.edir.financialregister.dateRequired))
          : (issue?.message ??
              t(translateKey(en.edir.financialregister.reviewTheEntryDetails))),
      );
      return;
    }

    setSaving(true);
    try {
      const base = `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/financial-register`;
      await apiRequest(
        entry ? `${base}/${encodeURIComponent(entry.id)}` : base,
        { method: entry ? "PATCH" : "POST", data: parsed.data },
      );
    } catch (submitError) {
      setSaving(false);
      if (isAxiosError(submitError) && submitError.response?.status === 403) {
        setError(
          t(
            translateKey(
              en.edir.financialregister.youDoNotHavePermissionToRecordEntries,
            ),
          ),
        );
        return;
      }
      const message = getErrorMessage(
        submitError,
        t(translateKey(en.edir.financialregister.couldNotRecordEntry)),
      );
      setError(
        message ===
          "Upload a valid evidence document for non-cash transactions."
          ? t(translateKey(en.edir.financialregister.nonCashEvidenceRequired))
          : message,
      );
      return;
    }

    setSaving(false);
    Toast.show({
      type: "success",
      text1: t(
        translateKey(
          entry
            ? en.edir.financialregister.entryUpdated
            : parsed.data.direction === "INCOME"
              ? en.edir.financialregister.incomeRecorded
              : en.edir.financialregister.expenseRecorded,
        ),
      ),
    });
    try {
      await onSaved();
    } catch (refreshError) {
      Toast.show({
        type: "error",
        text1: t(
          translateKey(
            en.edir.financialregister.entrySavedRegisterRefreshFailed,
          ),
        ),
        text2: getErrorMessage(
          refreshError,
          t(translateKey(en.edir.financialregister.weCouldntLoadThisRegister)),
        ),
      });
    }
  }

  return (
    <View className="flex-1">
      <FormWrapper<EntryFormValues>
        ref={formRef}
        headerTitle={i18n.t(translateKey(recordTitle))}
        headerShown
        backInHeader
        onValuesChange={handleValuesChange}
        defaultValues={{
          direction: initialDirection,
          category: entry?.category ?? "",
          paymentMethod:
            (entry?.paymentMethod as EntryFormValues["paymentMethod"]) ??
            "CASH",
          evidenceFileId: entry?.evidenceFileId ?? null,
          description: entry?.title ?? "",
          amount: entry?.amount ?? "",
          // Editing keeps the recorded time until the date is changed.
          occurredAt: entry
            ? new Date(entry.date).toISOString()
            : occurredAtFor(localDate()),
          reference: entry?.reference ?? "",
        }}
        schema={entryFormSchema}
        fields={fields}
        bottomElement={
          error ? (
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          ) : undefined
        }
        buttonTitle={translateKey(
          entry ? en.edir.financialregister.saveChanges : recordTitle,
        )}
        submitButtonPosition="footer"
        loading={saving}
        disabled={saving || uploadingEvidence}
        onSubmit={(values) => void save(values)}
        onSuccess={() => {}}
        onError={() => {}}
        formatFieldError={(message) =>
          message ===
          "Upload a valid evidence document for non-cash transactions."
            ? t(translateKey(en.edir.financialregister.nonCashEvidenceRequired))
            : message
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    borderRadius: 13,
    padding: 4,
    gap: 4,
  },
  trackItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  trackItemSelected: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  trackText: { fontSize: scale(12.5) },
  field: { gap: 6, marginTop: 12 },
  label: { fontSize: scale(12), fontFamily: "PlusJakartaSansMedium" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  chipText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  row: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  cell: { flex: 1, minWidth: 0 },
  error: { fontSize: scale(11) },
});
