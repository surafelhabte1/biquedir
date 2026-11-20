import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { EditMemberScreen } from "@/src/components/equb/members/edit/edit-member-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { useLocalSearchParams } from "expo-router";

// FormWrapper renders its own header, so the gate only shows one while loading.
export default function EqubEditMemberRoute() {
  const { participationId = "" } = useLocalSearchParams<{ participationId?: string }>();
  return (
    <EqubWorkspaceGate title="Edit member" subject="members" showHeader={false}>
      {({ tenantId, workspaceId, actions, cycle }) =>
        cycle ? (
          <EditMemberScreen
            scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }}
            cycle={cycle}
            participationId={participationId}
            canEdit={canManageMembers(actions, cycle)}
          />
        ) : (
          <WorkspaceMessage title="No current cycle" description="This member's cycle is not available." />
        )
      }
    </EqubWorkspaceGate>
  );
}
