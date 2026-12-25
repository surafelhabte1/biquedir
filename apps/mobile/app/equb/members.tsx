import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { MembersListScreen } from "@/src/components/equb/members/members-list-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import { router, type Href } from "expo-router";
import { FileUp } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { useState } from "react";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function EqubMembersRoute() {
  const { colors } = useTheme();
  const [memberCount, setMemberCount] = useState<number>();
  const membersTitle = i18n.t(
    translateKey(en.more.members.title, "more.members.title"),
  );
  return (
    <EqubWorkspaceGate
      title={
        memberCount !== undefined
          ? `${membersTitle} (${memberCount})`
          : membersTitle
      }
      subject="members"
      headerActions={({ actions, cycle }) =>
        cycle && canManageMembers(actions, cycle) && actions.readParticipants
          ? [
              {
                icon: <FileUp size={22} color={colors.onPrimary} />,
                onPress: () => router.push("/equb/import-members" as Href),
                animated: false,
                accessibilityLabel: translateKey(en.equb.members.importMembers),
              },
            ]
          : []
      }
    >
      {({ tenantId, workspaceId, actions, cycle, isMemberView }) =>
        cycle ? (
          <MembersListScreen
            key={cycle.equbCycleId}
            scope={{ tenantId, workspaceId, cycleId: cycle.equbCycleId }}
            cycle={cycle}
            canRead={actions.readParticipants}
            canReadPersons={actions.readPersons}
            isMemberView={isMemberView}
            onCountChange={setMemberCount}
            onAdd={
              canManageMembers(actions, cycle)
                ? () => router.push("/equb/add-member" as Href)
                : undefined
            }
          />
        ) : (
          <WorkspaceMessage
            title={translateKey(en.equb.overviewtsx.noCurrentCycle)}
            description={translateKey(
              en.equb.membersWillAppearHereWhenAnActiveOrReadyCycleIsAvailable,
            )}
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
