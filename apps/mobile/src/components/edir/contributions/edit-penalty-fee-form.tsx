import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { Info, Lock } from "lucide-react-native";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateField } from "../date-field";
import {
  updateObligationBatch,
  useInvalidateContributions,
  type ContributionScope,
} from "./contribution-data";
import {
  customTypeFor,
  obligationTypeName,
  type PenaltyFeeCategory,
  type CustomObligationAmount,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

type PenaltyEditValues = {
  reason: string;
  dueDate: string;
};

// Read-only field: label over a grey box with a lock icon.
function LockedField({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.locked}>
      <Text
        disableTranslation
        style={[styles.fieldLabel, { color: colors.onSurface }]}
      >
        {i18n.t(translateKey(label))}
      </Text>
      <View
        style={[
          styles.lockedBox,
          {
            borderColor: colors.outlineVariant,
            backgroundColor: colors.surfaceVariant,
          },
        ]}
      >
        <Lock size={16} color={colors.onSurfaceVariant} />
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.lockedValue, { color: colors.onSurfaceVariant }]}
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

function DueDateField(props: {
  label: string;
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  return (
    <View style={styles.dueDate}>
      <DateField compact {...props} />
    </View>
  );
}

export function EditPenaltyFeeForm({
  scope,
  category,
  customObligationAmounts,
  bottomSheetMode = false,
  onDone,
}: {
  scope: ContributionScope;
  category: PenaltyFeeCategory;
  customObligationAmounts: CustomObligationAmount[];
  bottomSheetMode?: boolean;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const invalidate = useInvalidateContributions(scope);
  const customType = customTypeFor(category.reason, customObligationAmounts);
  const initialReason = customType
    ? (category.reason?.slice(customType.name.length + 2) ?? "")
    : (category.reason ?? "");
  const fields: FieldConfig<PenaltyEditValues>[] = [
    {
      name: "reason",
      element: TextArea,
      props: {
        label: translateKey(
          en.edir.contributions.reason2,
          "edir.contributions.reason2",
        ),
        mode: textInputMode.OUTLINE,
        maxLength: 1000,
        bottomSheetInput: bottomSheetMode,
      },
    },
    {
      name: "dueDate",
      element: DueDateField,
      props: { label: translateKey(en.edir.contributions.dueDate) },
    },
  ];

  async function save(values: PenaltyEditValues) {
    setError("");
    const parsed = EdirValidation.OneOffObligationUpdate.safeParse(values);
    if (!parsed.success || !category.batchId) {
      setError(translateKey(en.edir.contributions.reviewPenaltyFeeDetails));
      return;
    }

    setSaving(true);
    try {
      await updateObligationBatch(scope, category.batchId, parsed.data);
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.contributions.penaltyFeeUpdated)),
      });
      await invalidate();
      await onDone();
    } catch {
      const message = translateKey(
        en.edir.contributions.couldNotUpdatePenaltyFee,
      );
      setError(message);
      Toast.show({ type: "error", text1: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<PenaltyEditValues>
      headerTitle={translateKey(en.edir.contributions.editPenalty)}
      headerShown={!bottomSheetMode}
      backInHeader={!bottomSheetMode}
      keyboardAvoidingEnabled={!bottomSheetMode}
      submitButtonPosition={bottomSheetMode ? "footer" : "header"}
      defaultValues={{
        reason: initialReason,
        dueDate: category.dueDate,
      }}
      schema={EdirValidation.OneOffObligationUpdate}
      fields={fields}
      buttonTitle={translateKey(en.common.save)}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <View style={styles.lockedRow}>
          <LockedField
            label={en.edir.penaltyFeeType}
            value={obligationTypeName(
              category.type,
              category.reason,
              customObligationAmounts,
            )}
          />
          <LockedField
            label={en.common.amount}
            value={`${Number(category.amount).toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`}
          />
        </View>
      }
      bottomElement={
        <View style={styles.bottom}>
          <View
            style={[styles.note, { backgroundColor: colors.primaryContainer }]}
          >
            <Info size={18} color={colors.primary} />
            <Text
              disableTranslation
              style={[styles.noteText, { color: colors.primary }]}
            >
              {i18n.t(
                translateKey(en.edir.contributions.editPenaltyFixedNotice),
              )}
            </Text>
          </View>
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

const styles = StyleSheet.create({
  lockedRow: { flexDirection: "row", gap: 8, marginBottom: 4 },
  locked: { flex: 1, minWidth: 0, gap: 6 },
  fieldLabel: { fontSize: scale(12), fontFamily: "PlusJakartaSansMedium" },
  lockedBox: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  lockedValue: { flex: 1, fontSize: scale(13) },
  dueDate: { marginTop: 10 },
  bottom: { gap: 8, paddingTop: 12, paddingBottom: 12 },
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 12,
    padding: 12,
  },
  noteText: { flex: 1, fontSize: scale(11.5), lineHeight: scale(17) },
});
