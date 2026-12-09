import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { SellRoundScreen } from "@/src/components/equb/draw/sell-round/sell-round-screen";
import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { isFinishedCycle } from "@/src/components/equb/setup/types";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

export default function EqubSellRoundRoute() {
  const { round } = useLocalSearchParams<{ round?: string }>();
  const roundNo = Number(round);
  return (
    <EqubWorkspaceGate
      title={`${i18n.t(translateKey(en.equb.collection.sellRound))} ${round ?? ""}`.trim()}
      subject="draw"
    >
      {({ tenantId, workspaceId, actions, cycle }) =>
        !cycle || !Number.isInteger(roundNo) || roundNo < 1 ? (
          <WorkspaceMessage
            title={translateKey(en.equb.collection.roundUnavailable)}
            description={translateKey(en.equb.thisRoundCouldNotBeFound)}
          />
        ) : !actions.activateCycles || isFinishedCycle(cycle) ? (
          <WorkspaceMessage
            title={translateKey(en.common.notAllowed)}
            description={translateKey(
              en.equb.youDoNotHavePermissionToSellRoundsInThisCycle,
            )}
          />
        ) : (
          <SellRoundScreen
            scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }}
            round={roundNo}
            price={cycle.snapshot.rules.roundSalePrice}
            currency={cycle.snapshot.rules.currency || "ETB"}
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
