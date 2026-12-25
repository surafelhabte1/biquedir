import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { MemberDetailsScreen } from "@/src/components/equb/members/details/member-details-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { Pencil } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EqubMemberDetailsRoute() {
  const { colors } = useTheme();
  const { participationId = "" } = useLocalSearchParams<{
    participationId?: string;
  }>();
  return (
    <EqubWorkspaceGate
      title={translateKey(en.equb.member.member)}
      subject="members"
      headerActions={({ actions, cycle }) =>
        cycle && canManageMembers(actions, cycle)
          ? [
              {
                icon: <Pencil size={22} color={colors.onPrimary} />,
                onPress: () =>
                  router.push(`/equb/member/${participationId}/edit` as Href),
                animated: false,
                accessibilityLabel: translateKey(en.equb.members.editMember),
              },
            ]
          : []
      }
    >
      {({ tenantId, workspaceId, actions, cycle, isMemberView }) =>
        cycle && actions.readParticipants ? (
          <MemberDetailsScreen
            scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }}
            cycle={cycle}
            participationId={participationId}
            canReadPersons={actions.readPersons}
            canEditAvatar={canManageMembers(actions, cycle)}
            isMemberView={isMemberView}
          />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.equb.members.memberUnavailable)}
            description={translateKey(
              en.equb.youDoNotHavePermissionToViewThisMember,
            )}
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
