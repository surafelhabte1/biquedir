import type { EqubCycle } from "../../../../../../packages/contracts/src/equb";
import { isFinishedCycle } from "../setup/types";
import type { EqubAvailableActions } from "../workspace-data";
import { WorkspaceMessage } from "../workspace-shared";
import { DrawScreen } from "./draw-screen";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

// The workspace's Draw tab: resolves the cycle and permissions for DrawScreen.
export function DrawTab({
  tenantId,
  workspaceId,
  cycle,
  actions,
  onGoToPayout,
  readOnly = false,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle | null;
  actions: EqubAvailableActions;
  onGoToPayout: () => void;
  /** Viewing a historical or finished cycle. */
  readOnly?: boolean;
}) {
  if (!actions.readCycles) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.draw.drawUnavailable)}
        description={translateKey(
          en.equb.youDoNotHavePermissionToViewThisEqubSDraw,
        )}
      />
    );
  }
  if (!cycle || !workspaceId) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.overviewtsx.noCurrentCycle)}
        description={translateKey(
          en.equb.draw.theDrawWillAppearHereWhenAnActiveCycleIsAvailable,
        )}
      />
    );
  }
  return (
    <DrawScreen
      key={cycle.equbCycleId}
      scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }}
      drawMode={
        cycle.snapshot.rules.drawMode === "UPFRONT" ? "UPFRONT" : "PER_ROUND"
      }
      // A finished cycle is read-only, as on the web.
      canManage={actions.activateCycles && !isFinishedCycle(cycle)}
      onGoToPayout={onGoToPayout}
      readOnly={readOnly || isFinishedCycle(cycle)}
    />
  );
}
