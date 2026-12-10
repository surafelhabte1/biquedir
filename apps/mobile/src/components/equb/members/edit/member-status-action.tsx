import i18n from "@/i18n";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import Button, { buttonMode } from "@/src/components/ui/button";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { deactivateParticipant, reactivateParticipant, removeParticipant } from "../members-data";
import {
  formatAmount,
  type EqubParticipation,
  type MembersScope,
} from "../types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

// Deactivating a member stops their saving and returns what they paid in;
// an inactive member can be activated again while the cycle is still READY.
export function MemberStatusAction({
  scope,
  member,
  canDeactivate,
  canReactivate,
  disabled = false,
  onDone,
}: {
  scope: MembersScope;
  member: EqubParticipation;
  canDeactivate: boolean;
  canReactivate: boolean;
  disabled?: boolean;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const active = member.currentStatus === "ACTIVE";
  const removable = active && canDeactivate && member.removable;
  if (active ? !canDeactivate : !canReactivate) return null;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setBusy(false);
    }
  }

  const deactivate = () =>
    run(async () => {
      const result = await deactivateParticipant(
        scope,
        member.cycleParticipationId,
      );
      const owed = Number(result.returnAmount) || 0;
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.members.memberLeft),
        text2:
          owed > 0
            ? `${formatAmount(owed, result.currency || "ETB")} is due in Payout.`
            : "No savings are due back.",
      });
    });

  const reactivate = () =>
    run(async () => {
      await reactivateParticipant(scope, member.cycleParticipationId);
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.members.memberActivated),
      });
    });

  const remove = () =>
    run(async () => {
      await removeParticipant(scope, member.cycleParticipationId);
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.members.memberRemovedFromCycle),
      });
    });

  function confirmDeactivate() {
    openConfirmationModal({
      title: translateKey(en.equb.members.memberLeaving),
      content: i18n.t(
        translateKey(
          en.equb
            .valuePositionsValueStopsSavingAndTheSavingsTheyPaidInAreReturned,
        ),
        {
          value0: member.personName ?? "This member",
          value1: member.positions ?? member.participationNo,
        },
      ),
      okButtonText: translateKey(en.equb.members.stopAndReturnSavings),
      cancelButtonText: translateKey(en.equb.members.keepMemberActive),
      onOk: () => void deactivate(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  return (
    <View style={{ marginTop: 8, marginBottom: 16, gap: 8 }}>
      <Button
        title={active ? "Deactivate member" : "Activate member"}
        onPress={active ? confirmDeactivate : () => void reactivate()}
        loading={busy}
        disabled={busy || disabled}
        mode={buttonMode.OUTLINE}
        tranparent
        textColor={active ? colors.error : colors.primary}
      />
      {removable ? (
        <Button
          title={translateKey(en.equb.members.removeFromEqub)}
          onPress={() => {
            openConfirmationModal({
              title: translateKey(en.equb.members.removeMemberFromCycle),
              content: translateKey(
                en.equb.members.removeMemberFromCycleConfirmation,
              ),
              okButtonText: translateKey(en.equb.members.removeFromEqub),
              cancelButtonText: translateKey(en.common.cancel),
              onOk: () => void remove(),
              onCancel: () => {},
            });
            openModal({
              content: <ConfirmationModal />,
              showLoadingSpin: false,
              widthPercent: 90,
            });
          }}
          loading={busy}
          disabled={busy || disabled}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.error}
        />
      ) : null}
    </View>
  );
}
