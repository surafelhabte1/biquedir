import {
  ContributionRouteShell,
  FormRouteMessage,
  type ContributionRouteContext,
} from "@/src/components/edir/contributions/contribution-route-shell";
import { AddPenaltyFeeForm } from "@/src/components/edir/contributions/add-penalty-fee-form";
import { useInvalidateContributions } from "@/src/components/edir/contributions/contribution-data";
import { openPenaltyMemberSelectionSheet } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import { usePenaltyFeeDraftStore } from "@/src/components/edir/contributions/penalty-fee-draft.store";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { router } from "expo-router";
import { useEffect } from "react";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function AddPenaltyFeeContent({
  context,
}: {
  context: ContributionRouteContext;
}) {
  const invalidate = useInvalidateContributions(context.scope);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const setMembershipIds = usePenaltyFeeDraftStore(
    (state) => state.setMembershipIds,
  );
  const { members, obligationAmounts, customObligationAmounts } =
    context.contributions.index;
  // Leaving the screen (back or after saving) discards the draft.
  useEffect(() => () => usePenaltyFeeDraftStore.getState().clearDraft(), []);

  if (context.actions.recordContributions !== true) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.addPenaltyFee)}
        title={translateKey(en.common.notAllowed)}
        description={translateKey(
          en.edir.youDoNotHavePermissionToRecordPenaltyFees,
        )}
      />
    );
  }
  if (members.length === 0) {
    return (
      <FormRouteMessage
        header={translateKey(en.edir.addPenaltyFee)}
        title={translateKey(en.edir.governance.noActiveMembers)}
        description={translateKey(
          en.edir.registerActiveMembersBeforeRecordingAPenaltyFee,
        )}
      />
    );
  }

  function openMemberSelection() {
    const draft = usePenaltyFeeDraftStore.getState().draft;
    if (!draft) return;
    openPenaltyMemberSelectionSheet({
      members,
      selectedMembershipIds: draft.membershipIds,
      onConfirm: (membershipIds) => {
        setMembershipIds(membershipIds);
        closeBottomSheet();
      },
      onCancel: closeBottomSheet,
    });
  }

  return (
    <AddPenaltyFeeForm
      scope={context.scope}
      members={members}
      obligationAmounts={obligationAmounts}
      customObligationAmounts={customObligationAmounts}
      onSelectMembers={openMemberSelection}
      onDone={async () => {
        await invalidate();
        router.back();
      }}
    />
  );
}

export default function EdirAddPenaltyFeeRoute() {
  return (
    <ContributionRouteShell
      title={translateKey(en.edir.addPenaltyFee)}
      formHeader
    >
      {(context) => <AddPenaltyFeeContent context={context} />}
    </ContributionRouteShell>
  );
}
