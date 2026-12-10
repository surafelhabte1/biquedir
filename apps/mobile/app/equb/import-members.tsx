import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { ImportMembersScreen } from "@/src/components/equb/members/import-members-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function ImportEqubMembersRoute() {
  return (
    <EqubWorkspaceGate
      title={translateKey(en.equb.members.importMembers)}
      subject="members"
    >
      {({ tenantId, workspaceId, workspace, actions, cycle }) =>
        cycle &&
        actions.readParticipants &&
        canManageMembers(actions, cycle) ? (
          <ImportMembersScreen
            key={`${tenantId}:${workspaceId}:${cycle.equbCycleId}`}
            scope={{
              tenantId,
              workspaceId,
              cycleId: cycle.equbCycleId,
            }}
            cycle={cycle}
            workspaceName={workspace.name}
            canReadCycles={actions.readCycles}
          />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.equb.members.memberAccessUnavailable)}
            description={translateKey(
              en.equb.youDoNotHavePermissionToViewEqubMembers,
            )}
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
