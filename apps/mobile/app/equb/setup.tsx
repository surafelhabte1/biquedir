import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { SetupScreen } from "@/src/components/equb/setup/setup-screen";
import { isFinishedCycle } from "@/src/components/equb/setup/types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EqubSetupRoute() {
  return (
    <EqubWorkspaceGate title={translateKey(en.equb.setup2, "equb.setup2")} subject="setup">
      {({ tenantId, workspaceId, workspace, actions, cycle }) => (
        <SetupScreen
          scope={{ tenantId, workspaceId }}
          profile={workspace.profile}
          cycleStatus={cycle?.lifecycleStatus}
          cycleOfficerRoles={cycle?.snapshot.rules.officerRoles}
          canRead={actions.readCycles}
          canEdit={actions.configureCycles && !isFinishedCycle(cycle)}
        />
      )}
    </EqubWorkspaceGate>
  );
}
