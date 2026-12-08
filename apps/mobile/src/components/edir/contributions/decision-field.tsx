import { SegmentedButtons } from "@/src/components/common/segmented-buttons";
import { Text } from "@/src/components/ui/text";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type ReviewDecision = "APPROVED" | "REJECTED";

// FormWrapper field element: approve / reject toggle.
export function DecisionField({
  label,
  value = "APPROVED",
  onChangeText,
  errorMessage,
}: {
  label: string;
  value?: ReviewDecision;
  onChangeText?: (value: ReviewDecision) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6, marginTop: 10 }}>
      <SegmentedButtons<ReviewDecision>
        label={label}
        value={value}
        onValueChange={(next) => onChangeText?.(next)}
        buttons={[
          { value: "APPROVED", label: translateKey(en.edir.contributions.approve, "edir.contributions.approve") },
          { value: "REJECTED", label: translateKey(en.edir.contributions.reject, "edir.contributions.reject") },
        ]}
      />
      {errorMessage ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}
