import { StaticSelect } from "@/src/components/common/static-select";
import { Text } from "@/src/components/ui/text";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { formatEtb } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type FeeTypeOption = {
  value: string;
  label: string;
  // Fixed amount from Amount settings; undefined when entered by hand (OTHER).
  amount?: string;
};

// FormWrapper field element: Penalty Fee type select that also shows the
// fixed amount configured for the chosen type.
export function FeeTypeField({
  options,
  value,
  onChangeText,
  errorMessage,
}: {
  options: FeeTypeOption[];
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const selected = options.find((option) => option.value === value);
  const configured = selected?.amount && Number(selected.amount) > 0;

  return (
    <View style={{ gap: 6, marginTop: 10 }}>
      <StaticSelect
        label={translateKey(en.edir.penaltyFeeType)}
        placeholder={translateKey(en.edir.selectAPenaltyFeeType)}
        headerTitle={translateKey(en.edir.selectPenaltyFeeType)}
        options={options}
        value={value}
        onChangeText={onChangeText}
      />
      {selected && selected.amount !== undefined ? (
        <Text
          disableTranslation
          style={{
            fontSize: scale(12),
            color: configured ? colors.onSurfaceVariant : colors.error,
          }}
        >
          {configured
            ? `Fixed amount: ${formatEtb(selected.amount!)} per member (from Amount settings)`
            : translateKey(
                en.edir.contributions
                  .noAmountIsConfiguredForThisTypeSetItInMoreAmountSettingsFirst,
              )}
        </Text>
      ) : null}
      {errorMessage ? (
        <Text
          disableTranslation
          style={{ color: colors.error, fontSize: scale(12) }}
        >
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}
