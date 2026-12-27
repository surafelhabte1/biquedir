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
  registerAddPenaltyFeeAction,
}: {
  scope: ContributionScope;
  actions: AvailableActions | null;
  /** Puts "Add penalty fee" in the workspace header while that tab shows. */
  registerAddPenaltyFeeAction?: (onPress?: () => void) => void;
}) {
  // `?tab=penalty-fees` (e.g. from the overview dashboard) selects that tab.
  const params = useLocalSearchParams<{ tab?: string }>();
  const requestedTab: ContributionTab | null =
    params.tab === "penalty-fees" || params.tab === "contributions"
      ? params.tab
      : null;
  const [tab, setTab] = useState<ContributionTab>(
    requestedTab ?? "contributions",
  );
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
        penaltyFees={
          <PenaltyFeesScreen
            scope={scope}
            actions={actions}
            active={tab === "penalty-fees"}
            registerAddAction={registerAddPenaltyFeeAction}
          />
        }
      />
    </View>
  );
}
