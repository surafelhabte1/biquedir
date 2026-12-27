import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { PaymentMethod } from "./types";

const methods: { value: PaymentMethod; label: string }[] = [
  { value: "CASH", label: en.edir.contributions.methodCash },
  { value: "MOBILE_TRANSFER", label: en.edir.contributions.methodMobile },
  { value: "BRANCH_TRANSFER", label: en.edir.contributions.methodBranch },
];

// FormWrapper field element: Cash / Mobile / Branch pill segment.
export function PaymentMethodSegment({
  label,
  value,
  onChangeText,
  errorMessage,
}: {
  label: string;
  value?: PaymentMethod;
  onChangeText?: (value: PaymentMethod) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors, dark } = useTheme();
  return (
    <View style={styles.field}>
      <Text
        disableTranslation
        style={[styles.label, { color: colors.onSurface }]}
      >
        {i18n.t(translateKey(label))}
      </Text>
      <View
        accessibilityRole="radiogroup"
        style={[
          styles.track,
          { backgroundColor: dark ? colors.surfaceVariant : "#E3ECF2" },
        ]}
      >
        {methods.map((method) => {
          const selected = method.value === value;
          return (
            <Pressable
              key={method.value}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => onChangeText?.(method.value)}
              style={[
                styles.item,
                selected && [
                  styles.itemSelected,
                  { backgroundColor: colors.surface },
                ],
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.itemText,
                  {
                    color: selected ? colors.primary : colors.onSurfaceVariant,
                    fontFamily: selected
                      ? "PlusJakartaSansBold"
                      : "PlusJakartaSansSemiBold",
                  },
                ]}
              >
                {i18n.t(translateKey(method.label))}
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
  field: { gap: 6, marginTop: 8 },
  label: { fontSize: scale(12), fontFamily: "PlusJakartaSansMedium" },
  track: { flexDirection: "row", borderRadius: 12, padding: 3, gap: 3 },
  item: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  itemSelected: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  itemText: { fontSize: scale(12.5) },
  error: { fontSize: scale(11) },
});
