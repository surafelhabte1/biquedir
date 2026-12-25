import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { ErrorMessage } from "@/src/components/ui/text-inputs";
import { ChevronDown } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export type BuyerOption = {
  value: string;
  positionNumber: number;
  name: string;
};

const initials = (name: string) =>
  name
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";

// The buyer field of the sell turn form. Tapping it calls onOpen, which swaps
// the app sheet to the buyer list; the chosen value comes back via the form.
export function BuyerSheetSelect({
  label,
  placeholder,
  options,
  value,
  onOpen,
  errorMessage,
}: {
  label: string;
  placeholder: string;
  options: BuyerOption[];
  value?: string;
  onOpen: () => void;
  onChangeText?: (value: string) => void;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const selected = options.find((option) => option.value === value);

  return (
    <View style={styles.field}>
      <Text
        disableTranslation
        style={[styles.label, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={i18n.t(label)}
        onPress={onOpen}
        android_ripple={{ color: "rgba(8, 126, 164, 0.08)" }}
        style={[
          styles.trigger,
          {
            backgroundColor: colors.surface,
            borderColor: errorMessage ? colors.error : colors.outline,
          },
        ]}
      >
        {selected ? (
          <View
            style={[
              styles.avatar,
              { backgroundColor: colors.primaryContainer },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.avatarText, { color: colors.primary }]}
            >
              {initials(selected.name)}
            </Text>
          </View>
        ) : null}
        <Text
          disableTranslation
          numberOfLines={1}
          style={[
            styles.value,
            { color: selected ? colors.onSurface : colors.onSurfaceVariant },
          ]}
        >
          {selected
            ? `#${selected.positionNumber} · ${selected.name}`
            : i18n.t(placeholder)}
        </Text>
        <ChevronDown size={18} color={colors.onSurfaceVariant} />
      </Pressable>
      {errorMessage ? <ErrorMessage message={errorMessage} show /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4, marginBottom: 12 },
  label: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    overflow: "hidden",
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  value: {
    flex: 1,
    minWidth: 0,
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
