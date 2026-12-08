import i18n from "@/i18n";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import { DateField } from "../../edir/date-field";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import type {
  RecordExpenseInput,
  RecordIncomeInput,
} from "../../../../../../packages/contracts/src/equb";
import {
  RecordExpenseSchema,
  RecordIncomeSchema,
} from "../../../../../../packages/validation/src/equb";
import type { FinancialDirection } from "../../common/financial-register/types";
import type { EqubCycle } from "../../../../../../packages/contracts/src/equb";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type IncomeFormValues = {
  incomeName: string;
  category: string;
  description: string;
  amount: string;
  currency: string;
  date: string;
};

type ExpenseFormValues = {
  expenseName: string;
  category: string;
  description: string;
  amount: string;
  currency: string;
  date: string;
  roundNo: string;
  evidence: string;
};

type FormValues = IncomeFormValues | ExpenseFormValues;

const incomeCategories = [
  "Round sale",
  "Penalty / Fine",
  "Interest earned",
  "Donation",
  "Registration fee",
  "Miscellaneous / Other",
].map((value) => ({ value, label: value }));

const expenseCategories = [
  "Hall / Venue Rental",
  "Refreshments & Hospitality",
  "Stationery & Printing",
  "Bank & Transaction Fees",
  "Transportation",
  "Security / Administration",
  "Miscellaneous / Other",
].map((value) => ({ value, label: value }));

function currentDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function EqubFinancialEntryForm({
  direction,
  cycle,
  onSaved,
  onCancel,
  onSave,
  defaultRound = 1,
}: {
  direction: FinancialDirection;
  cycle: EqubCycle;
  defaultRound?: number;
  onSaved: () => Promise<void>;
  onCancel: () => void;
  onSave: (input: RecordIncomeInput | RecordExpenseInput) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const currency = (cycle.snapshot.rules.currency || "ETB").toUpperCase();
  const isIncome = direction === "INCOME";
  const fields: FieldConfig<FormValues>[] = [
    {
      name: isIncome ? "incomeName" : "expenseName",
      element: TextInput,
      props: {
        label: isIncome ? "Income name" : "Expense name",
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
    },
    {
      name: "category",
      element: StaticSelect,
      props: {
        label: translateKey(en.common.category),
        placeholder: translateKey(en.edir.financialregister.selectACategory),
        options: isIncome ? incomeCategories : expenseCategories,
      },
    },
    {
      name: "amount",
      element: TextInput,
      props: {
        label: i18n.t(translateKey(en.equb.amountValue), {
          value0: currency,
        }),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "date",
      element: DateField,
      props: {
        label: isIncome ? "Date received" : "Date incurred",
      },
    },
    ...(!isIncome
      ? [
          {
            name: "roundNo" as const,
            element: TextInput,
            props: {
              label: translateKey(en.equb.financialregister.roundPeriod),
              mode: textInputMode.OUTLINE,
              keyboardType: "number-pad",
            },
          },
        ]
      : []),
    {
      name: "description",
      element: TextArea,
      props: {
        label: translateKey(en.common.description),
        mode: textInputMode.OUTLINE,
        numberOfLines: 3,
        maxLength: 1000,
      },
    },
    ...(!isIncome
      ? [
          {
            name: "evidence" as const,
            element: TextInput,
            props: {
              label: translateKey(
                en.equb.financialregister.supportingEvidenceOptional,
              ),
              mode: textInputMode.OUTLINE,
              maxLength: 1000,
            },
          },
        ]
      : []),
  ];

  async function save(values: FormValues) {
    setError("");
    const parsed = isIncome
      ? RecordIncomeSchema.safeParse(values)
      : RecordExpenseSchema.safeParse(values);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Review the entry details.");
      return;
    }

    setSaving(true);
    try {
      await onSave(parsed.data);
      await onSaved();
      closeBottomSheet();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : `Could not record ${direction.toLocaleLowerCase()}.`,
      );
    } finally {
      setSaving(false);
    }
  }

  const defaultValues: FormValues = isIncome
    ? {
        incomeName: "",
        category: incomeCategories[0]!.value,
        description: "",
        amount: "",
        currency,
        date: currentDate(),
      }
    : {
        expenseName: "",
        category: expenseCategories[0]!.value,
        description: "",
        amount: "",
        currency,
        date: currentDate(),
        roundNo: String(defaultRound),
        evidence: "",
      };

  return (
    <View className="flex-1 px-1 pb-4">
      <FormWrapper<FormValues>
        headerTitle={i18n.t(translateKey(en.edir.recordValue), {
          value0: isIncome ? "income" : "expense",
        })}
        headerShown={false}
        defaultValues={defaultValues}
        schema={isIncome ? RecordIncomeSchema : RecordExpenseSchema}
        fields={fields}
        topElement={
          <Text
            disableTranslation
            className="rounded-xl p-3 text-sm"
            style={{
              backgroundColor: colors.surfaceVariant,
              color: colors.onSurfaceVariant,
            }}
          >
            {translateKey(
              en.equb.financialregister.thisEntryWillBeAddedToCycle,
            )}{" "}
            {cycle.name}.
          </Text>
        }
        bottomElement={
          error ? (
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          ) : undefined
        }
        buttonTitle={`Record ${isIncome ? "income" : "expense"}`}
        cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
        onCancel={onCancel}
        submitButtonPosition="footer"
        loading={saving}
        disabled={saving}
        onSubmit={(values) => void save(values)}
        onSuccess={() => {}}
        onError={() => {}}
      />
    </View>
  );
}
