import { Text } from "@/src/components/ui/text";
import { Check } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import i18n from "@/i18n";

/** Single-choice picker shown as chips (FormWrapper field element). */
export function ChipSelectField({
  label,
  options,
  value,
  onChangeText,
  disabled = false,
  hint,
  errorMessage,
}: {
  label: string;
  options: { value: string; label: string }[];
  value?: string;
  onChangeText?: (value: string) => void;
  disabled?: boolean;
  hint?: string;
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
        {i18n.t(label)}
      </Text>
      <View style={styles.chips}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onChangeText?.(option.value)}
              android_ripple={{ color: "rgba(8, 126, 164, 0.12)" }}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? colors.primary : colors.surface,
                  borderColor: selected ? colors.primary : colors.outline,
                  opacity: disabled && !selected ? 0.5 : 1,
                },
              ]}
            >
              {selected ? (
                <Check size={14} color={colors.onPrimary} strokeWidth={2.5} />
              ) : null}
              <Text
                disableTranslation
                style={[
                  styles.chipText,
                  { color: selected ? colors.onPrimary : colors.onSurface },
                ]}
              >
                {i18n.t(option.label)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {hint ? (
        <Text
          disableTranslation
          style={[styles.hint, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(hint)}
        </Text>
      ) : null}
      {errorMessage ? (
        <Text style={[styles.hint, { color: colors.error }]}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 8, marginBottom: 14 },
  label: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 8,
    overflow: "hidden",
  },
  chipText: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  hint: { fontSize: scale(10.5) },
});
