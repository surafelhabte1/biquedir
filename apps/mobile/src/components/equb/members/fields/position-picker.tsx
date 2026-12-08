import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// Free position numbers to choose from; ones another member holds are shown
// but closed, and once enough are chosen the rest close until one is given back.
export function PositionPicker({
  capacity,
  holders,
  chosen,
  needed,
  onChange,
  disabled,
}: {
  capacity: number;
  holders: Map<number, { name: string }>;
  chosen: number[];
  needed: number;
  onChange: (positions: number[]) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const slots = Array.from({ length: capacity }, (_, i) => i + 1);
  const full = chosen.length >= needed;
  const hint = full
    ? needed === 1
      ? "Position chosen."
      : `All ${needed} positions chosen.`
    : `Choose ${needed - chosen.length} more.`;

  return (
    <View style={styles.field}>
      <Text disableTranslation style={[styles.label, { color: colors.onSurfaceVariant }]}>
        {needed === 1 ? translateKey(en.common.position, "common.position") : `Positions (choose ${needed})`}
      </Text>
      {slots.length === 0 ? (
        <Text disableTranslation style={[styles.hint, { color: colors.error }]}>
          {translateKey(en.equb.members.setMaxPositionsInSetupToChoosePositions)}
        </Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.slots}>
          {slots.map((no) => {
            const holder = holders.get(no);
            const isChosen = chosen.includes(no);
            const closed = disabled || Boolean(holder) || (!isChosen && full);
            return (
              <TouchableOpacity
                key={no}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isChosen, disabled: closed }}
                accessibilityLabel={holder ? `Position ${no}, held by ${holder.name}` : `Position ${no}`}
                disabled={closed}
                onPress={() =>
                  onChange(isChosen ? chosen.filter((n) => n !== no) : [...chosen, no])
                }
                style={[
                  styles.slot,
                  {
                    borderColor: isChosen ? colors.primary : colors.outlineVariant,
                    backgroundColor: isChosen
                      ? colors.primary
                      : holder
                        ? colors.surfaceVariant
                        : colors.surface,
                    opacity: holder ? 0.55 : 1,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    styles.slotText,
                    { color: isChosen ? colors.onPrimary : colors.onSurface },
                  ]}
                >
                  {no}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
      <Text disableTranslation style={[styles.hint, { color: colors.onSurfaceVariant }]}>
        {hint}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6, marginTop: 12 },
  label: { fontSize: scale(12), fontFamily: "PlusJakartaSansMedium" },
  slots: { gap: 6, paddingVertical: 2 },
  slot: {
    minWidth: 42,
    height: 42,
    borderWidth: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  slotText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  hint: { fontSize: scale(11) },
});
