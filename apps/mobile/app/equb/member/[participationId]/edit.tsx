import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { EditMemberScreen } from "@/src/components/equb/members/edit/edit-member-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { useLocalSearchParams } from "expo-router";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

// FormWrapper renders its own header, so the gate only shows one while loading.
export default function EqubEditMemberRoute() {
  const { participationId = "" } = useLocalSearchParams<{ participationId?: string }>();
  return (
    <EqubWorkspaceGate title={translateKey(en.equb.members.editMember)} subject="members" showHeader={false}>
      {({ tenantId, workspaceId, actions, cycle }) =>
        cycle ? (
          <EditMemberScreen
            scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }}
            cycle={cycle}
            participationId={participationId}
            canEdit={canManageMembers(actions, cycle)}
          />
        ) : (
          <WorkspaceMessage title={translateKey(en.equb.overviewtsx.noCurrentCycle)} description={translateKey(en.equb.thisMembersCycleIsNotAvailable)} />
        )
      }
    </EqubWorkspaceGate>
  );
}
