import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { MembersListScreen } from "@/src/components/equb/members/members-list-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { router, type Href } from "expo-router";
import { UserRoundPlus } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EqubMembersRoute() {
  const { colors } = useTheme();
  return (
    <EqubWorkspaceGate
      title={translateKey(en.more.members.title, "more.members.title")}
      subject="members"
      headerActions={({ actions, cycle }) =>
        cycle && canManageMembers(actions, cycle)
          ? [
              {
                icon: <UserRoundPlus size={24} color={colors.onPrimary} />,
                onPress: () => router.push("/equb/add-member" as Href),
                animated: false,
                accessibilityLabel: translateKey(en.members.addMember),
              },
            ]
          : []
      }
    >
      {({ tenantId, workspaceId, actions, cycle }) =>
        cycle ? (
          <MembersListScreen
            key={cycle.equbCycleId}
            scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }}
            cycle={cycle}
            canRead={actions.readParticipants}
            canReadPersons={actions.readPersons}
          />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.equb.overviewtsx.noCurrentCycle)}
            description={translateKey(en.equb.membersWillAppearHereWhenAnActiveOrReadyCycleIsAvailable)}
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
