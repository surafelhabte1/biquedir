import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { MembersListScreen } from "@/src/components/equb/members/members-list-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { router, type Href } from "expo-router";
import { UserRoundPlus } from "lucide-react-native";
import { useTheme } from "react-native-paper";

export default function EqubMembersRoute() {
  const { colors } = useTheme();
  return (
    <EqubWorkspaceGate
      title="Members"
      subject="members"
      headerActions={({ actions, cycle }) =>
        cycle && canManageMembers(actions, cycle)
          ? [
              {
                icon: <UserRoundPlus size={24} color={colors.onPrimary} />,
                onPress: () => router.push("/equb/add-member" as Href),
                animated: false,
                accessibilityLabel: "Add member",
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
            title="No current cycle"
            description="Members will appear here when an active or ready cycle is available."
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
