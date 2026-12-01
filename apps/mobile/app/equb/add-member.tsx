import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { AddMemberScreen } from "@/src/components/equb/members/add-member/add-member-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";

// FormWrapper renders its own header, so the gate only shows one while loading.
export default function EqubAddMemberRoute() {
  return (
    <EqubWorkspaceGate title="Add member" subject="members" showHeader={false}>
      {({ tenantId, workspaceId, actions, cycle }) =>
        cycle && canManageMembers(actions, cycle) ? (
          <AddMemberScreen scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }} cycle={cycle} />
        ) : (
          <WorkspaceMessage
            title="Not allowed"
            description="You cannot add members to this cycle."
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
