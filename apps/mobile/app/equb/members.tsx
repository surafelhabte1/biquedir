import { EqubWorkspaceGate } from "@/src/components/equb/equb-workspace-gate";
import { MembersListScreen } from "@/src/components/equb/members/members-list-screen";
import { canManageMembers } from "@/src/components/equb/members/types";
import { WorkspaceMessage } from "@/src/components/equb/workspace-shared";
import Button, { buttonMode } from "@/src/components/ui/button";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { router, type Href } from "expo-router";
import { UserRoundPlus } from "lucide-react-native";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { Text } from "@/src/components/ui/text";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { scale } from "react-native-size-matters";

export default function EqubMembersRoute() {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );

  const showAddOptions = (canImport: boolean) => {
    openBottomSheet({
      title: translateKey(en.equb.members.addMembers),
      fitToContents: true,
      children: (
        <View style={{ gap: 8, paddingBottom: 8 }}>
          <Button
            title={translateKey(en.equb.members.addSingleMember)}
            onPress={() => {
              closeBottomSheet();
              router.push("/equb/add-member" as Href);
            }}
            style={{ marginBottom: 0 }}
          />
          <Button
            title={translateKey(en.equb.members.importMembers)}
            mode={buttonMode.OUTLINE}
            textColor={colors.primary}
            disabled={!canImport}
            onPress={() => {
              closeBottomSheet();
              router.push("/equb/import-members" as Href);
            }}
            style={{ marginBottom: 0 }}
          />
          {!canImport ? (
            <Text
              style={{
                color: colors.onSurfaceVariant,
                fontSize: scale(12),
                textAlign: "center",
              }}
            >
              {translateKey(en.equb.youDoNotHavePermissionToViewEqubMembers)}
            </Text>
          ) : null}
        </View>
      ),
      containerStyle: {
        header: {
          paddingHorizontal: 20,
        },
        body: {
          paddingHorizontal: 20,
        },
      },
    });
  };

  return (
    <EqubWorkspaceGate
      title={translateKey(en.more.members.title, "more.members.title")}
      subject="members"
      headerActions={({ actions, cycle }) =>
        cycle && canManageMembers(actions, cycle)
          ? [
              {
                icon: <UserRoundPlus size={24} color={colors.onPrimary} />,
                onPress: () => showAddOptions(actions.readParticipants),
                animated: false,
                accessibilityLabel: translateKey(en.equb.members.addMembers),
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
            description={translateKey(
              en.equb.membersWillAppearHereWhenAnActiveOrReadyCycleIsAvailable,
            )}
          />
        )
      }
    </EqubWorkspaceGate>
  );
}
