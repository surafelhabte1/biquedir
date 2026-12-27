import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  removeObligationMember,
  useInvalidateContributions,
} from "./contribution-data";
import i18n from "@/i18n";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import Button from "@/src/components/ui/button";
import { Pill, toneColors } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { router } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { ContributionRouteContext } from "./contribution-route-shell";
import { openReviewPaymentRequest } from "./contribution-routes";
import { EvidencePreview } from "./evidence-preview";
import { PaymentHistory } from "./payment-history";
import { RecordPaymentForm } from "./record-payment-form";
import {
  formatDate,
  formatDateTime,
  intervalName,
  obligationTypeName,
  paymentMethodLabel,
  paymentStatusFor,
  paymentStatusLabel,
  type Obligation,
  type PaymentStatus,
} from "./types";
import { useState } from "react";
import { UserMinus } from "lucide-react-native";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const formatAmount = (value?: string | number | null) =>
  `${Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`;

const statusTones = {
  PAID: "success",
  PARTIAL: "warning",
  PENDING: "warning",
  UNPAID: "danger",
} as const satisfies Record<PaymentStatus, string>;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/** "Monthly contribution · Regular contribution", or fee type · reason. */
function obligationTypeLine(
  obligation: Obligation,
  context: ContributionRouteContext,
) {
  const interval = intervalName(
    obligation.scheduleInterval ?? null,
    obligation.scheduleCustomIntervalDays,
  );
  const parts =
    obligation.type === "REGULAR_CONTRIBUTION"
      ? [
          interval
            ? i18n.t(translateKey(en.edir.contributions.intervalContribution), {
                interval,
              })
            : null,
          i18n.t(translateKey(en.edir.contributions.regularContribution)),
        ]
      : [
          obligationTypeName(
            obligation.type,
            obligation.reason,
            context.contributions.index.customObligationAmounts,
          ),
          obligation.reason || null,
        ];
  return parts.filter(Boolean).join(" · ");
}

/** App bar title: member name over the contribution / fee type. */
export function ObligationHeaderTitle({
  context,
  obligation,
}: {
  context: ContributionRouteContext;
  obligation: Obligation;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.headerRow}>
      <View
        style={[
          styles.headerAvatar,
          { backgroundColor: colors.primaryContainer },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.headerAvatarText, { color: colors.primary }]}
        >
          {initials(obligation.memberName)}
        </Text>
      </View>
      <View style={styles.headerTitle}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.headerName, { color: colors.onPrimary }]}
        >
          {obligation.memberName}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.headerSub, { color: colors.onPrimary }]}
        >
          {obligationTypeLine(obligation, context)}
        </Text>
      </View>
    </View>
  );
}

/** App bar payment status pill. */
export function ObligationHeaderStatus({
  context,
  obligation,
}: {
  context: ContributionRouteContext;
  obligation: Obligation;
}) {
  const status = paymentStatusFor(
    obligation,
    context.contributions.index.pending,
  );
  return (
    <View style={styles.headerStatus}>
      <Pill
        label={
          status === "PENDING"
            ? i18n.t(translateKey(en.edir.contributions.inReview))
            : paymentStatusLabel(status)
        }
        tone={statusTones[status]}
      />
    </View>
  );
}

// One member's contribution or Penalty Fee: amounts, pending request and payment history.
export function ObligationDetailScreen({
  context,
  obligationId,
}: {
  context: ContributionRouteContext;
  obligationId: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const invalidate = useInvalidateContributions(context.scope);
  const [removingFeeMember, setRemovingFeeMember] = useState(false);
  const { obligations, pending } = context.contributions.index;
  const obligation = obligations.find(
    (item) => item.obligationId === obligationId,
  );

  if (!obligation) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.contributions.contributionUnavailable)}
        description={translateKey(
          en.edir.contributions.thisContributionRecordCouldNotBeFound,
        )}
      />
    );
  }
  const memberObligation = obligation;

  const pendingRequest = pending.get(obligation.obligationId)?.[0] ?? null;
  const outstanding = Number(obligation.outstandingAmount);
  const canRecord = context.actions.recordContributions === true;
  const isContribution = obligation.type === "REGULAR_CONTRIBUTION";
  const canRemoveFeeMember =
    !isContribution &&
    context.actions.recordContributions === true &&
    context.actions.manageOneOffObligations === true;
  const hasPendingRequest = Boolean(
    pending.get(obligation.obligationId)?.length,
  );

  function openRecordPayment() {
    if (!canRecord || outstanding <= 0 || hasPendingRequest) return;
    openBottomSheet({
      title: translateKey(en.edir.contributions.recordPayment),
      snapPoints: "auto",
      fitToContents: true,
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
      children: (
        <RecordPaymentForm
          scope={context.scope}
          obligation={memberObligation}
          headerShown={false}
          onCancel={closeBottomSheet}
          onDone={async () => {
            await invalidate();
            closeBottomSheet();
          }}
        />
      ),
    });
  }

  async function removeFeeMember() {
    if (!canRemoveFeeMember || removingFeeMember) return;
    if (hasPendingRequest) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.edir.contributions.reviewPendingRequestBeforeRemoval,
        ),
      });
      return;
    }
    if (
      Number(memberObligation.allocatedAmount) > 0 ||
      memberObligation.payments.length > 0
    ) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.contributions.paidFeeMemberCannotBeRemoved),
      });
      return;
    }

    setRemovingFeeMember(true);
    try {
      await removeObligationMember(
        context.scope,
        memberObligation.obligationId,
      );
      await invalidate();
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.contributions.feeMemberRemoved),
      });
      router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.contributions.couldNotRemoveFeeMember),
        text2: getErrorMessage(
          error,
          translateKey(en.edir.contributions.couldNotRemoveFeeMember),
        ),
      });
    } finally {
      setRemovingFeeMember(false);
    }
  }

  function confirmRemoveFeeMember() {
    if (!canRemoveFeeMember || removingFeeMember) return;
    openConfirmationModal({
      title: translateKey(en.edir.contributions.removeFeeMember),
      content: i18n.t(
        translateKey(en.edir.contributions.confirmRemoveFeeMember),
        { memberName: memberObligation.memberName },
      ),
      okButtonText: translateKey(en.edir.contributions.removeFeeMember),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void removeFeeMember(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
  }

  const danger = toneColors(theme, "danger").fg;
  const warningBorder = theme.dark
    ? toneColors(theme, "warning").fg
    : "#FACC15";
  const facts: { key: string; label: string; value: string; color?: string }[] =
    [
      {
        key: "due",
        label: en.edir.contributions.dueDate,
        value: `${formatDate(obligation.dueDate)}${obligation.collectionTime ? ` · ${obligation.collectionTime}` : ""}`,
      },
      {
        key: "amount",
        label: en.edir.contributions.amountEtb,
        value: formatAmount(obligation.amount),
      },
      ...(outstanding > 0
        ? [
            {
              key: "remaining",
              label: en.edir.contributions.remainingAmount,
              value: formatAmount(outstanding),
              color: danger,
            },
          ]
        : []),
    ];
  const requestRows = pendingRequest
    ? [
        {
          key: "amount",
          label: en.edir.contributions.amountSubmitted,
          value: formatAmount(pendingRequest.amount),
        },
        {
          key: "method",
          label: en.edir.contributions.paymentMethod,
          value: paymentMethodLabel(pendingRequest.paymentMethod),
        },
        {
          key: "date",
          label: en.edir.contributions.datePaid,
          value: formatDateTime(pendingRequest.paidAt),
        },
        ...(pendingRequest.externalReference
          ? [
              {
                key: "reference",
                label: en.common.reference,
                value: pendingRequest.externalReference,
              },
            ]
          : []),
        ...(pendingRequest.memberNote
          ? [
              {
                key: "note",
                label: en.edir.contributions.memberNote,
                value: pendingRequest.memberNote,
              },
            ]
          : []),
      ]
    : [];
  const showRecordPayment = canRecord && !pendingRequest && outstanding > 0;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <View style={styles.facts}>
            {facts.map((fact) => (
              <View
                key={fact.key}
                style={[styles.fact, fact.key === "due" && styles.factStart]}
              >
                <Text
                  disableTranslation
                  style={[styles.factLabel, { color: colors.onSurfaceVariant }]}
                >
                  {i18n.t(translateKey(fact.label)).toLocaleUpperCase()}
                </Text>
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[
                    styles.factValue,
                    { color: fact.color ?? colors.onSurface },
                  ]}
                >
                  {fact.value}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {pendingRequest ? (
          <View
            style={[
              styles.card,
              styles.pendingCard,
              { backgroundColor: colors.surface, borderColor: warningBorder },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.sectionTitle, { color: colors.onSurface }]}
            >
              {i18n.t(
                translateKey(en.edir.contributions.pendingPaymentRequest),
              )}
            </Text>
            <View>
              {requestRows.map((row) => (
                <View
                  key={row.key}
                  style={[styles.row, { borderBottomColor: colors.outline }]}
                >
                  <Text
                    disableTranslation
                    style={[
                      styles.rowLabel,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {i18n.t(translateKey(row.label))}
                  </Text>
                  <Text
                    disableTranslation
                    style={[styles.rowValue, { color: colors.onSurface }]}
                  >
                    {row.value}
                  </Text>
                </View>
              ))}
            </View>
            {pendingRequest.evidenceFileId ? (
              <EvidencePreview
                tenantId={context.scope.tenantId}
                fileId={pendingRequest.evidenceFileId}
                filename={pendingRequest.evidenceFilename}
                variant="box"
              />
            ) : null}
            {canRecord ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  openReviewPaymentRequest(pendingRequest.requestId)
                }
                style={[
                  styles.reviewButton,
                  { backgroundColor: colors.primary },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.reviewText, { color: colors.onPrimary }]}
                >
                  {i18n.t(translateKey(en.edir.contributions.reviewPayment))}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <PaymentHistory
          tenantId={context.scope.tenantId}
          payments={obligation.payments}
          card
        />

        {canRemoveFeeMember ? (
          <Pressable
            accessibilityRole="button"
            onPress={confirmRemoveFeeMember}
            disabled={removingFeeMember}
            style={[
              styles.removeButton,
              {
                backgroundColor: colors.surface,
                borderColor: danger,
                opacity: removingFeeMember ? 0.6 : 1,
              },
            ]}
          >
            {removingFeeMember ? (
              <ActivityIndicator size="small" color={danger} />
            ) : (
              <UserMinus size={18} color={danger} />
            )}
            <Text
              disableTranslation
              style={[styles.removeText, { color: danger }]}
            >
              {i18n.t(
                translateKey(en.edir.contributions.removeFeeMemberFromFee),
              )}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {showRecordPayment ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <Button
            title={translateKey(en.edir.contributions.recordPayment)}
            onPress={openRecordPayment}
            style={styles.action}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: 12,
    paddingBottom: 24,
    gap: 10,
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  pendingCard: { borderWidth: 1.5, gap: 8 },
  caption: { fontSize: scale(11) },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  headerAvatarText: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
  headerTitle: { flexShrink: 1, minWidth: 0, gap: 1 },
  headerName: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  headerSub: { fontSize: scale(10.5), opacity: 0.85 },
  headerStatus: { marginRight: 12 },
  facts: { flexDirection: "row", justifyContent: "space-evenly", gap: 8 },
  fact: { flex: 1, alignItems: "center", gap: 2 },
  factStart: { alignItems: "flex-start" },
  factLabel: {
    fontSize: scale(9.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.6,
  },
  factValue: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  sectionTitle: {
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderStyle: "dashed",
  },
  rowLabel: { fontSize: scale(11) },
  rowValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  reviewButton: {
    minHeight: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  reviewText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  removeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 12,
  },
  removeText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  action: {
    marginBottom: 0,
  },
});
