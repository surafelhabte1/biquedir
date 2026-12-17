import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useState } from "react";
import { View } from "react-native";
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
  formatEtb,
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
  const customType = customTypeFor(
    category.reason,
    customObligationAmounts,
  );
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
      element: DateField,
      props: { label: translateKey(en.edir.contributions.dueDate) },
    },
  ];

  async function save(values: PenaltyEditValues) {
    setError("");
    const parsed = EdirValidation.OneOffObligationUpdate.safeParse(values);
    if (!parsed.success || !category.batchId) {
      setError(
        translateKey(en.edir.contributions.reviewPenaltyFeeDetails),
      );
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
        <View
          style={{
            borderRadius: 12,
            padding: 12,
            gap: 12,
            backgroundColor: colors.surfaceVariant,
          }}
        >
          <TextInput
            label={translateKey(en.edir.penaltyFeeType)}
            mode={textInputMode.OUTLINE}
            value={obligationTypeName(
              category.type,
              category.reason,
              customObligationAmounts,
            )}
            disabled
          />
          <TextInput
            label={translateKey(en.edir.contributions.amountEtb)}
            mode={textInputMode.OUTLINE}
            value={formatEtb(category.amount)}
            disabled
          />
        </View>
      }
      bottomElement={
        error ? (
          <Text disableTranslation style={{ color: colors.error }}>
            {error}
          </Text>
        ) : null
      }
    />
  );
}
