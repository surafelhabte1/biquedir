import { SegmentedButtons } from "@/src/components/common/segmented-buttons";
import { Text } from "@/src/components/ui/text";
import { View } from "react-native";
import { useTheme } from "react-native-paper";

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
          { value: "APPROVED", label: "Approve" },
          { value: "REJECTED", label: "Reject" },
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
