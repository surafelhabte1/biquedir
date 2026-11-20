import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { SetupScreen } from "@/src/components/equb/setup/setup-screen";
import { isFinishedCycle } from "@/src/components/equb/setup/types";

export default function EqubSetupRoute() {
  return (
    <EqubWorkspaceGate title="Setup" subject="setup">
      {({ tenantId, workspaceId, workspace, actions, cycle }) => (
        <SetupScreen
          scope={{ tenantId, workspaceId }}
          profile={workspace.profile}
          cycleStatus={cycle?.lifecycleStatus}
          canRead={actions.readCycles}
          canEdit={actions.configureCycles && !isFinishedCycle(cycle)}
        />
      )}
    </EqubWorkspaceGate>
  );
}
