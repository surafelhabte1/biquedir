import { Pressable } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useTheme } from "react-native-paper";
import { Text } from "@/src/components/ui/text";
import { ContributionRouteShell } from "@/src/components/edir/contributions/contribution-route-shell";
import { PenaltyMemberSelectionScreen } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { usePenaltyFeeDraftStore } from "@/src/components/edir/contributions/penalty-fee-draft.store";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { useCallback, useState } from "react";
import { scale } from "react-native-size-matters";

function getDraftMembershipIds(batchId?: string) {
  const draftStore = usePenaltyFeeDraftStore.getState();
  if (batchId) {
    return draftStore.existingFeeDraft?.batchId === batchId
      ? draftStore.existingFeeDraft.membershipIds
      : [];
  }
  return draftStore.draft?.membershipIds ?? [];
}

export default function SelectPenaltyMembersRoute() {
  const { colors } = useTheme();
  const { batchId } = useLocalSearchParams<{ batchId?: string }>();
  const setMembershipIds = usePenaltyFeeDraftStore(
    (state) => state.setMembershipIds,
  );
  const setExistingFeeMembershipIds = usePenaltyFeeDraftStore(
    (state) => state.setExistingFeeMembershipIds,
  );
  const [selectedMembershipIds, setSelectedMembershipIds] = useState(() =>
    getDraftMembershipIds(batchId),
  );

  useFocusEffect(
    useCallback(() => {
      setSelectedMembershipIds([...getDraftMembershipIds(batchId)]);
    }, [batchId]),
  );

  return (
    <ContributionRouteShell
      title={translateKey(en.edir.contributions.selectMembers)}
      headerRightForContext={() => (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            if (batchId) setExistingFeeMembershipIds(selectedMembershipIds);
            else setMembershipIds(selectedMembershipIds);
            router.back();
          }}
          style={{
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}
        >
          <Text
            disableTranslation
            style={{
              color: colors.onPrimary,
              fontFamily: "PlusJakartaSansSemiBold",
              fontSize: scale(14),
            }}
          >
            {translateKey(en.common.add)} ({selectedMembershipIds.length})
          </Text>
        </Pressable>
      )}
    >
      {(context) => {
        const category = batchId
          ? context.contributions.index.penaltyCategories.find(
              (item) => item.batchId === batchId,
            )
          : undefined;
        if (batchId && !category) {
          return (
            <WorkspaceMessage
              title={translateKey(
                en.edir.contributions.feeAssignmentUnavailable,
              )}
              description={translateKey(
                en.edir.contributions.feeAssignmentCouldNotBeFound,
              )}
            />
          );
        }
        const assignedIds = new Set(
          category?.members.map((member) => member.membershipId) ?? [],
        );
        const members = batchId
          ? context.contributions.index.members.filter(
              (member) => !assignedIds.has(member.membershipId),
            )
          : context.contributions.index.members;
        return (
          <PenaltyMemberSelectionScreen
            members={members}
            selectedMembershipIds={selectedMembershipIds}
            onSelectionChange={setSelectedMembershipIds}
          />
        );
      }}
    </ContributionRouteShell>
  );
}
