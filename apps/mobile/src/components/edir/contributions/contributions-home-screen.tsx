import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import type { AvailableActions } from "../../../../../../packages/contracts/src/edir";
import type { ContributionScope } from "./contribution-data";
import { ContributionPeriodsScreen } from "./contribution-periods-screen";
import { ContributionTabs, type ContributionTab } from "./contribution-tabs";
import { PenaltyFeesScreen } from "./penalty-fees-screen";

// Contribution tab content: switches between scheduled contributions and
// one-time Penalty Fees (both read from the same contribution register).
export function ContributionsHomeScreen({
  scope,
  actions,
}: {
  scope: ContributionScope;
  actions: AvailableActions | null;
}) {
  // `?tab=penalty-fees` (e.g. from the overview dashboard) selects that tab.
  const params = useLocalSearchParams<{ tab?: string }>();
  const requestedTab: ContributionTab | null =
    params.tab === "penalty-fees" || params.tab === "contributions" ? params.tab : null;
  const [tab, setTab] = useState<ContributionTab>(requestedTab ?? "contributions");
  useEffect(() => {
    if (requestedTab) setTab(requestedTab);
  }, [requestedTab]);
  return (
    <View style={{ flex: 1 }}>
      <ContributionTabs
        value={tab}
        onChange={setTab}
        contributions={
          <ContributionPeriodsScreen scope={scope} actions={actions} />
        }
        penaltyFees={<PenaltyFeesScreen scope={scope} actions={actions} />}
      />
    </View>
  );
}
