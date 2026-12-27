import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { toneColors } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { CircleCheck, CircleX } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export type ReviewDecision = "APPROVED" | "REJECTED";

// FormWrapper field element: approve / reject as two selectable cards.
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
  const theme = useTheme();
  const { colors } = theme;
  const success = toneColors(theme, "success").fg;
  const danger = toneColors(theme, "danger").fg;
  const options = [
    {
      value: "APPROVED" as const,
      label: en.edir.contributions.approve,
      color: success,
      icon: (selected: boolean) =>
        selected ? (
          <CircleCheck size={22} color={colors.surface} fill={success} />
        ) : (
          <CircleCheck size={22} color={success} />
        ),
    },
    {
      value: "REJECTED" as const,
      label: en.edir.contributions.reject,
      color: danger,
      icon: (selected: boolean) =>
        selected ? (
          <CircleX size={22} color={colors.surface} fill={danger} />
        ) : (
          <CircleX size={22} color={danger} />
        ),
    },
  ];

  return (
    <View style={styles.field}>
      <Text
        disableTranslation
        style={[styles.label, { color: colors.onSurface }]}
      >
        {i18n.t(translateKey(label))}
      </Text>
      <View style={styles.options}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChangeText?.(option.value)}
              style={[
                styles.option,
                {
                  backgroundColor: colors.surface,
                  borderColor: selected ? option.color : colors.outlineVariant,
                  borderWidth: selected ? 1.5 : 1,
                },
              ]}
            >
              {option.icon(selected)}
              <Text
                disableTranslation
                style={[styles.optionText, { color: colors.onSurface }]}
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
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8, marginTop: 4, marginBottom: 12 },
  label: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  options: { flexDirection: "row", gap: 10 },
  option: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  optionText: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  error: { fontSize: scale(11.5) },
});
