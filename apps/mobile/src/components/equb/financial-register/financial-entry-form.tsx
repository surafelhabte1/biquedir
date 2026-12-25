import i18n from "@/i18n";
import { Info } from "lucide-react-native";
import { Banner } from "@/src/components/ui/design-kit";
import Button, { buttonMode } from "@/src/components/ui/button";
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
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { BoxDate, BoxInput, ChipGroup, FormField } from "../setup/setup-ui";

type Values = {
  name: string;
  category: string;
  description: string;
  amount: string;
  date: string;
  roundNo: string;
  evidence: string;
};

type FieldName = keyof Values;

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

/** Maps a schema issue path to the form field that shows it. */
function fieldOf(path: PropertyKey | undefined): FieldName | undefined {
  if (path === "incomeName" || path === "expenseName") return "name";
  if (
    path === "category" ||
    path === "description" ||
    path === "amount" ||
    path === "date" ||
    path === "roundNo" ||
    path === "evidence"
  ) {
    return path;
  }
  return undefined;
}

/** Friendly, field-specific messages instead of the schema's generic ones. */
function friendlyError(
  field: FieldName,
  isIncome: boolean,
  value: string,
): string {
  const fr = en.equb.financialregister;
  switch (field) {
    case "name":
      return translateKey(isIncome ? fr.errorIncomeName : fr.errorExpenseName);
    case "category":
      return translateKey(fr.errorCategory);
    case "description":
      return translateKey(
        value.trim() ? fr.errorDescriptionInvalid : fr.errorDescriptionRequired,
      );
    case "amount":
      return translateKey(fr.errorAmount);
    case "date":
      return translateKey(fr.errorDate);
    case "roundNo":
      return translateKey(fr.errorRound);
    case "evidence":
      return translateKey(fr.errorEvidence);
  }
}

export function EqubFinancialEntryForm({
  direction,
  cycle,
  onSaved,
  onSave,
  defaultRound = 1,
}: {
  direction: FinancialDirection;
  cycle: EqubCycle;
  defaultRound?: number;
  onSaved: () => Promise<void>;
  /** No longer shown: the sheet closes by swipe or its close icon. */
  onCancel?: () => void;
  onSave: (input: RecordIncomeInput | RecordExpenseInput) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const isIncome = direction === "INCOME";
  const categories = isIncome ? incomeCategories : expenseCategories;
  const currency = (cycle.snapshot.rules.currency || "ETB").toUpperCase();
  const [values, setValues] = useState<Values>({
    name: "",
    category: categories[0]!.value,
    description: "",
    amount: "",
    date: currentDate(),
    roundNo: isIncome ? "" : String(defaultRound),
    evidence: "",
  });
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (field: FieldName) => (value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  async function save() {
    setError("");
    const roundNo = values.roundNo.trim();
    const parsed = isIncome
      ? RecordIncomeSchema.safeParse({
          incomeName: values.name,
          category: values.category,
          description: values.description,
          amount: values.amount,
          currency,
          date: values.date,
          ...(roundNo ? { roundNo } : {}),
        })
      : RecordExpenseSchema.safeParse({
          expenseName: values.name,
          category: values.category,
          description: values.description,
          amount: values.amount,
          currency,
          date: values.date,
          roundNo,
          evidence: values.evidence,
        });
    if (!parsed.success) {
      const next: Partial<Record<FieldName, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = fieldOf(issue.path[0]);
        if (field && !next[field]) {
          next[field] = friendlyError(field, isIncome, values[field]);
        }
      }
      setErrors(next);
      if (!Object.keys(next).length) {
        setError(
          parsed.error.issues[0]?.message ?? "Review the entry details.",
        );
      }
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

  const dateLabel = isIncome ? "Date received" : "Date incurred";

  return (
    <View style={styles.form}>
      <FormField label={i18n.t(translateKey(en.common.category))}>
        <ChipGroup
          options={categories}
          value={values.category}
          onChange={set("category")}
        />
      </FormField>

      <FormField
        label={isIncome ? "Income name" : "Expense name"}
        error={errors.name}
      >
        <BoxInput
          inSheet
          value={values.name}
          onChangeText={set("name")}
          maxLength={200}
          error={Boolean(errors.name)}
        />
      </FormField>

      <View style={styles.row}>
        <FormField
          label={i18n.t(translateKey(en.equb.amountValue), {
            value0: currency,
          })}
          error={errors.amount}
        >
          <BoxInput
            inSheet
            value={values.amount}
            onChangeText={set("amount")}
            keyboardType="decimal-pad"
            placeholder="0.00"
            error={Boolean(errors.amount)}
          />
        </FormField>
        <FormField
          label={i18n.t(translateKey(en.equb.financialregister.roundPeriod))}
          error={errors.roundNo}
        >
          <BoxInput
            inSheet
            value={values.roundNo}
            onChangeText={set("roundNo")}
            keyboardType="number-pad"
            maxLength={4}
            placeholder="—"
            error={Boolean(errors.roundNo)}
          />
        </FormField>
      </View>

      <FormField label={dateLabel} error={errors.date}>
        <BoxDate
          label={dateLabel}
          value={values.date}
          onChange={set("date")}
          error={Boolean(errors.date)}
        />
      </FormField>

      <FormField
        label={i18n.t(translateKey(en.common.description))}
        error={errors.description}
      >
        <BoxInput
          inSheet
          multiline
          value={values.description}
          onChangeText={set("description")}
          maxLength={1000}
          error={Boolean(errors.description)}
        />
      </FormField>

      {!isIncome ? (
        <FormField
          label={i18n.t(
            translateKey(en.equb.financialregister.supportingEvidenceOptional),
          )}
          error={errors.evidence}
        >
          <BoxInput
            inSheet
            value={values.evidence}
            onChangeText={set("evidence")}
            maxLength={1000}
            error={Boolean(errors.evidence)}
          />
        </FormField>
      ) : null}

      <View
        style={[styles.note, { backgroundColor: colors.secondaryContainer }]}
      >
        <Info size={16} color={colors.primary} />
        <Text
          disableTranslation
          style={[styles.noteText, { color: colors.onSurface }]}
        >
          {i18n.t(
            translateKey(en.equb.financialregister.thisEntryWillBeAddedToCycle),
          )}{" "}
          <Text disableTranslation style={styles.noteStrong}>
            {cycle.name}
          </Text>
        </Text>
      </View>

      {error ? <Banner tone="danger" message={error} compact /> : null}

      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            title={`Record ${isIncome ? "income" : "expense"}`}
            mode={buttonMode.CONTAINED}
            onPress={() => void save()}
            loading={saving}
            disabled={saving}
            style={{ marginBottom: 0 }}
            contentStyle={styles.buttonContent}
            labelStyle={styles.buttonLabel}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12, paddingHorizontal: 4, paddingBottom: 16 },
  row: { flexDirection: "row", gap: 10 },
  note: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  noteText: { flex: 1, fontSize: scale(11), lineHeight: scale(16) },
  noteStrong: { fontFamily: "PlusJakartaSansBold" },
  actions: { flexDirection: "row", gap: 10, marginTop: 2 },
  action: { flex: 1 },
  buttonContent: { height: 44 },
  buttonLabel: { fontSize: scale(12.5) },
});
