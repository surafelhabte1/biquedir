import { router, useLocalSearchParams } from "expo-router";
import {
  ContributionRouteShell,
  FormRouteMessage,
} from "@/src/components/edir/contributions/contribution-route-shell";
import { AddObligationMembersForm } from "@/src/components/edir/contributions/add-obligation-members-form";
import { openPenaltyMemberSelectionSheet } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import { usePenaltyFeeDraftStore } from "@/src/components/edir/contributions/penalty-fee-draft.store";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export default function AddObligationMembersRoute() {
  const { batchId } = useLocalSearchParams<{ batchId?: string }>();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const setExistingFeeMembershipIds = usePenaltyFeeDraftStore(
    (state) => state.setExistingFeeMembershipIds,
  );
  const header = translateKey(en.edir.contributions.addMembersToFee);
  return (
    <ContributionRouteShell title={header} formHeader>
      {(context) => {
        const category = context.contributions.index.penaltyCategories.find(
          (item) => item.batchId === batchId,
        );
        if (
          context.actions.recordContributions !== true ||
          context.actions.manageOneOffObligations !== true
        ) {
          return (
            <FormRouteMessage
              header={header}
              title={translateKey(en.common.notAllowed)}
              description={translateKey(
                en.edir.contributions.onlyChairpersonCanManagePenaltyFees,
              )}
            />
          );
        }
        if (!category || !category.batchId) {
          return (
            <FormRouteMessage
              header={header}
              title={translateKey(
                en.edir.contributions.feeAssignmentUnavailable,
              )}
              description={translateKey(
                en.edir.contributions.feeAssignmentCouldNotBeFound,
              )}
            />
          );
        }
        const openMemberSelection = () => {
          const draft = usePenaltyFeeDraftStore.getState().existingFeeDraft;
          const assignedIds = new Set(
            category.members.map((member) => member.membershipId),
          );
          openPenaltyMemberSelectionSheet({
            members: context.contributions.index.members.filter(
              (member) => !assignedIds.has(member.membershipId),
            ),
            selectedMembershipIds:
              draft?.batchId === category.batchId ? draft.membershipIds : [],
            onConfirm: (membershipIds) => {
              setExistingFeeMembershipIds(membershipIds);
              closeBottomSheet();
            },
            onCancel: closeBottomSheet,
          });
        };
        return (
          <AddObligationMembersForm
            scope={context.scope}
            category={category}
            activeMembers={context.contributions.index.members}
            customObligationAmounts={
              context.contributions.index.customObligationAmounts
            }
            onSelectMembers={openMemberSelection}
            onDone={async () => router.back()}
          />
        );
      }}
    </ContributionRouteShell>
  );
}
