import type { EqubCycle } from "../../../../../../packages/contracts/src/equb";
import { isFinishedCycle } from "../setup/types";
import type { EqubAvailableActions } from "../workspace-data";
import { WorkspaceMessage } from "../workspace-shared";
import { DrawScreen } from "./draw-screen";

// The workspace's Draw tab: resolves the cycle and permissions for DrawScreen.
export function DrawTab({
  tenantId,
  workspaceId,
  cycle,
  actions,
  onGoToPayout,
}: {
  tenantId: string;
  workspaceId: string;
  cycle: EqubCycle | null;
  actions: EqubAvailableActions;
  onGoToPayout: () => void;
}) {
  if (!actions.readCycles) {
    return (
      <WorkspaceMessage
        title="Draw unavailable"
        description="You do not have permission to view this Equb's draw."
      />
    );
  }
  if (!cycle || !workspaceId) {
    return (
      <WorkspaceMessage
        title="No current cycle"
        description="The draw will appear here when an active cycle is available."
      />
    );
  }
  return (
    <DrawScreen
      key={cycle.equbCycleId}
      scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }}
      drawMode={cycle.snapshot.rules.drawMode === "UPFRONT" ? "UPFRONT" : "PER_ROUND"}
      // A finished cycle is read-only, as on the web.
      canManage={actions.activateCycles && !isFinishedCycle(cycle)}
      onGoToPayout={onGoToPayout}
    />
  );
}
