import { useState } from "react";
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
  const [tab, setTab] = useState<ContributionTab>("contributions");
  return (
    <View style={{ flex: 1 }}>
      <ContributionTabs value={tab} onChange={setTab} />
      {tab === "contributions" ? (
        <ContributionPeriodsScreen scope={scope} actions={actions} />
      ) : (
        <PenaltyFeesScreen scope={scope} actions={actions} />
      )}
    </View>
  );
}
