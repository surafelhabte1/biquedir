import i18n from "@/i18n";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import {
  Index as ContextMenu,
  type MenuItemtype,
} from "@/src/components/common/menu";
import Toast from "@/src/utils/toast";
import { useState } from "react";
import { useTheme } from "react-native-paper";
import { Pressable, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { Text } from "@/src/components/ui/text";
import { Pill, statusTone } from "@/src/components/ui/design-kit";
import { formatStatus } from "../../workspace-shared";
import {
  MoreVertical,
  Trash2,
  UserCheck,
  UserMinus,
} from "lucide-react-native";
import {
  deactivateParticipant,
  reactivateParticipant,
  removeParticipant,
} from "../members-data";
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
  variant = "menu",
  onDone,
  onRemoved,
}: {
  scope: MembersScope;
  member: EqubParticipation;
  canDeactivate: boolean;
  canReactivate: boolean;
  disabled?: boolean;
  /** "card" shows a Membership status card with the actions as buttons. */
  variant?: "menu" | "card";
  onDone: () => Promise<void>;
  /** Runs after a removal instead of onDone; defaults to onDone. */
  onRemoved?: () => Promise<void>;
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

  async function run(work: () => Promise<void>, after = onDone) {
    setBusy(true);
    try {
      await work();
      await after();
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
    }, onRemoved ?? onDone);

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

  function confirmRemove() {
    openConfirmationModal({
      title: translateKey(en.equb.members.removeMemberFromCycle),
      content: translateKey(en.equb.members.removeMemberFromCycleConfirmation),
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
  }

  if (variant === "card") {
    const off = busy || disabled;
    return (
      <View
        style={[
          cardStyles.card,
          {
            backgroundColor: colors.surface,
            borderColor: active ? colors.errorContainer : colors.outlineVariant,
          },
        ]}
      >
        <View style={cardStyles.head}>
          <Text
            disableTranslation
            style={[cardStyles.title, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.equb.members.membershipStatus))}
          </Text>
          <Pill
            label={formatStatus(member.currentStatus)}
            tone={statusTone(member.currentStatus)}
          />
        </View>
        {active ? (
          <>
            {removable ? (
              <CardAction
                label={i18n.t(
                  translateKey(en.equb.members.removeMemberFromEqub),
                )}
                color={colors.error}
                borderColor={colors.errorContainer}
                disabled={off}
                onPress={confirmRemove}
              />
            ) : (
              <Text
                disableTranslation
                style={[cardStyles.note, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.equb.members.cannotRemoveHasPayments))}
              </Text>
            )}
          </>
        ) : (
          <CardAction
            label="Activate member"
            color={colors.primary}
            borderColor={colors.outline}
            disabled={off}
            onPress={() => void reactivate()}
          />
        )}
      </View>
    );
  }

  const items: MenuItemtype[] = active
    ? [
        {
          title: "Deactivate member",
          value: "deactivate",
          leadingIcon: <UserMinus size={20} color={colors.error} />,
          titleColor: colors.error,
          disabled: busy || disabled,
          onPress: confirmDeactivate,
        },
        ...(removable
          ? [
              {
                title: translateKey(en.equb.members.removeFromEqub),
                value: "remove",
                leadingIcon: <Trash2 size={20} color={colors.error} />,
                titleColor: colors.error,
                disabled: busy || disabled,
                onPress: confirmRemove,
              },
            ]
          : []),
      ]
    : [
        {
          title: "Activate member",
          value: "activate",
          leadingIcon: <UserCheck size={20} color={colors.primary} />,
          titleColor: colors.primary,
          disabled: busy || disabled,
          onPress: () => void reactivate(),
        },
      ];

  return (
    <ContextMenu
      items={items}
      headerTitle="Member actions"
      icon={<MoreVertical size={22} color={colors.onPrimary} />}
      accessibilityLabel="Member actions"
      showCloseIcon
      closeBeforePress
      disabled={busy || disabled}
      style={{ paddingHorizontal: 12 }}
    />
  );
}

function CardAction({
  label,
  color,
  borderColor,
  disabled,
  onPress,
}: {
  label: string;
  color: string;
  borderColor: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: "rgba(0,0,0,0.06)" }}
      style={[cardStyles.action, { borderColor, opacity: disabled ? 0.5 : 1 }]}
    >
      <Text disableTranslation style={[cardStyles.actionText, { color }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 10,
    marginTop: 16,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  note: { fontSize: scale(11), lineHeight: scale(16) },
  action: {
    borderWidth: 1,
    borderRadius: 12,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    overflow: "hidden",
  },
  actionText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
});
