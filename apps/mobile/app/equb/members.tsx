import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { Members } from "@/src/components/equb/members";

export default function EqubMembersRoute() {
  return (
    <EqubWorkspaceGate title="Members" subject="members">
      {({ tenantId, workspaceId, actions, cycle }) => (
        <Members
          tenantId={tenantId}
          workspaceId={workspaceId}
          cycle={cycle}
          canRead={actions.readParticipants}
        />
      )}
    </EqubWorkspaceGate>
  );
}
