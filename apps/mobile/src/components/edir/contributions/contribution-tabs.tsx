import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type ContributionTab = "contributions" | "penalty-fees";

const tabs: { value: ContributionTab; label: string }[] = [
  { value: "contributions", label: translateKey(en.edir.contributions.contributions) },
  { value: "penalty-fees", label: translateKey(en.edir.contributions.penaltyFees) },
];

// Contributions / Penalty fees switch, styled like the income/expense toggle.
export function ContributionTabs({
  value,
  onChange,
}: {
  value: ContributionTab;
  onChange: (tab: ContributionTab) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      className="mx-4 mt-4 flex-row rounded-xl p-1"
      style={{ backgroundColor: colors.surfaceVariant }}
    >
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <TouchableOpacity
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(tab.value)}
            className="flex-1 items-center rounded-lg px-3 py-2.5"
            style={{ backgroundColor: selected ? colors.surface : "transparent" }}
          >
            <Text
              disableTranslation
              className="text-sm"
              style={{
                color: selected ? colors.primary : colors.onSurfaceVariant,
                fontFamily: selected
                  ? "PlusJakartaSansSemiBold"
                  : "PlusJakartaSansMedium",
              }}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
