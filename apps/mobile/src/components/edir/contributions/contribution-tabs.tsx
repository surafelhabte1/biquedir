import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export type ContributionTab = "contributions" | "penalty-fees";

// Pill segmented control; both screens stay mounted so switching tabs doesn't
// remount their data queries.
export function ContributionTabs({
  value,
  onChange,
  contributions,
  penaltyFees,
}: {
  value: ContributionTab;
  onChange: (tab: ContributionTab) => void;
  contributions: ReactNode;
  penaltyFees: ReactNode;
}) {
  const { colors, dark } = useTheme();
  const tabs: { value: ContributionTab; label: string }[] = [
    {
      value: "contributions",
      label: i18n.t(translateKey(en.edir.contributions.contributions)),
    },
    {
      value: "penalty-fees",
      label: i18n.t(translateKey(en.edir.contributions.penaltyFees)),
    },
  ];

  return (
    <View style={styles.screen}>
      <View
        accessibilityRole="tablist"
        style={[
          styles.segment,
          { backgroundColor: dark ? colors.surfaceVariant : "#E3ECF2" },
        ]}
      >
        {tabs.map((tab) => {
          const selected = tab.value === value;
          return (
            <Pressable
              key={tab.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => onChange(tab.value)}
              style={[
                styles.segmentItem,
                selected && [
                  styles.segmentItemSelected,
                  { backgroundColor: colors.surface },
                ],
              ]}
            >
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  styles.segmentText,
                  {
                    color: selected ? colors.primary : colors.onSurfaceVariant,
                    fontFamily: selected
                      ? "PlusJakartaSansBold"
                      : "PlusJakartaSansSemiBold",
                  },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={value === "contributions" ? styles.screen : styles.hidden}>
        {contributions}
      </View>
      <View style={value === "penalty-fees" ? styles.screen : styles.hidden}>
        {penaltyFees}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: "none" },
  segment: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 13,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentItemSelected: {
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: { fontSize: scale(12.5) },
});
