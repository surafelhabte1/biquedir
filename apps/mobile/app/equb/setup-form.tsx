import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { SetupFormScreen } from "@/src/components/equb/setup/setup-form-screen";
import { isFinishedCycle } from "@/src/components/equb/setup/types";
import { useLocalSearchParams } from "expo-router";

// FormWrapper renders its own header, so the gate only shows one while the
// workspace is loading.
export default function EqubSetupFormRoute() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  return (
    <EqubWorkspaceGate title="Setup" subject="setup" showHeader={false}>
      {({ tenantId, workspaceId, workspace, actions, cycle }) => (
        <SetupFormScreen
          scope={{ tenantId, workspaceId }}
          section={section}
          profile={workspace.profile}
          cycle={cycle}
          canEdit={actions.configureCycles && !isFinishedCycle(cycle)}
        />
      )}
    </EqubWorkspaceGate>
  );
}
