import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { useCallback, useEffect, type ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import {
  TabScreen,
  Tabs,
  TabsProvider,
  useTabNavigation,
} from "react-native-paper-tabs";

export type ContributionTab = "contributions" | "penalty-fees";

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
  const defaultIndex = value === "contributions" ? 0 : 1;
  const handleChangeIndex = useCallback(
    (index: number) => onChange(index === 0 ? "contributions" : "penalty-fees"),
    [onChange],
  );

  return (
    <TabsProvider
      defaultIndex={defaultIndex}
      onChangeIndex={handleChangeIndex}
    >
      <ContributionTabScreens
        value={value}
        contributions={contributions}
        penaltyFees={penaltyFees}
      />
    </TabsProvider>
  );
}

function ContributionTabScreens({
  value,
  contributions,
  penaltyFees,
}: {
  value: ContributionTab;
  contributions: ReactNode;
  penaltyFees: ReactNode;
}) {
  const { colors } = useTheme();
  const navigateToTab = useTabNavigation();

  useEffect(() => {
    navigateToTab(value === "contributions" ? 0 : 1);
  }, [navigateToTab, value]);

  // Keep both screens mounted so tab changes don't remount their data queries.
  return (
    <Tabs
      uppercase={false}
      style={{
        backgroundColor: colors.surfaceVariant,
        borderRadius: 12,
        overflow: "hidden",
      }}
      tabHeaderStyle={{ marginHorizontal: 16, marginTop: 16 }}
      tabLabelStyle={{
        fontFamily: "PlusJakartaSansMedium",
        letterSpacing: 0,
      }}
      mode="fixed"
    >
      <TabScreen label={i18n.t(translateKey(en.edir.contributions.contributions))}>
        <View style={{ flex: 1 }}>
          {contributions}
        </View>
      </TabScreen>
      <TabScreen label={i18n.t(translateKey(en.edir.contributions.penaltyFees))}>
        <View style={{ flex: 1 }}>
          {penaltyFees}
        </View>
      </TabScreen>
    </Tabs>
  );
}
