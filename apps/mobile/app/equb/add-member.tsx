import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { AddMemberScreen } from "@/src/components/equb/members/add-member/add-member-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

// FormWrapper renders its own header, so the gate only shows one while loading.
export default function EqubAddMemberRoute() {
  return (
    <EqubWorkspaceGate title={translateKey(en.members.addMember)} subject="members" showHeader={false}>
      {({ tenantId, workspaceId, actions, cycle }) =>
        cycle && canManageMembers(actions, cycle) ? (
          <AddMemberScreen scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }} cycle={cycle} />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.common.notAllowed)}
            description={translateKey(en.equb.youCannotAddMembersToThisCycle)}
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
