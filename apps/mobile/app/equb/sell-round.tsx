import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { SellRoundScreen } from "@/src/components/equb/draw/sell-round/sell-round-screen";
import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { isFinishedCycle } from "@/src/components/equb/setup/types";
import { useLocalSearchParams } from "expo-router";

export default function EqubSellRoundRoute() {
  const { round } = useLocalSearchParams<{ round?: string }>();
  const roundNo = Number(round);
  return (
    <EqubWorkspaceGate title={`Sell round ${round ?? ""}`.trim()} subject="draw">
      {({ tenantId, workspaceId, actions, cycle }) =>
        !cycle || !Number.isInteger(roundNo) || roundNo < 1 ? (
          <WorkspaceMessage title="Round unavailable" description="This round could not be found." />
        ) : !actions.activateCycles || isFinishedCycle(cycle) ? (
          <WorkspaceMessage
            title="Not allowed"
            description="You do not have permission to sell rounds in this cycle."
          />
        ) : (
          <SellRoundScreen
            scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }}
            round={roundNo}
            price={cycle.snapshot.rules.roundSalePrice}
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
