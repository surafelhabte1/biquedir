import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  removeObligationMember,
  useInvalidateContributions,
} from "./contribution-data";
import i18n from "@/i18n";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  InfoRow,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { ContributionRouteContext } from "./contribution-route-shell";
import { openReviewPaymentRequest } from "./contribution-routes";
import { EvidencePreview } from "./evidence-preview";
import { PaymentHistory } from "./payment-history";
import { PaymentStatusBadge } from "./payment-status-badge";
import { RecordPaymentForm } from "./record-payment-form";
import {
  formatDate,
  formatEtb,
  intervalName,
  obligationTypeName,
  paymentMethodLabel,
  paymentStatusFor,
} from "./types";
import { useState } from "react";
import { Trash2 } from "lucide-react-native";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// One member's contribution or Penalty Fee: amounts, pending request and payment history.
export function ObligationDetailScreen({
  context,
  obligationId,
}: {
  context: ContributionRouteContext;
  obligationId: string;
}) {
  const { colors } = useTheme();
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

  const status = paymentStatusFor(obligation, pending);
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
  const interval = intervalName(
    obligation.scheduleInterval ?? null,
    obligation.scheduleCustomIntervalDays,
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

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <View style={styles.head}>
          <View style={styles.copy}>
            <Text
              disableTranslation
              style={[styles.title, { color: colors.onSurface }]}
            >
              {obligation.memberName}
            </Text>
            <Text
              disableTranslation
              style={[styles.caption, { color: colors.onSurfaceVariant }]}
            >
              #{obligation.memberNumber}
            </Text>
          </View>
          <PaymentStatusBadge status={status} />
        </View>
        {isContribution ? (
          <InfoRow
            label={translateKey(en.tabs.contribution)}
            value={
              interval
                ? i18n.t(
                    translateKey(en.edir.contributions.intervalContribution),
                    { interval },
                  )
                : translateKey(en.edir.contributions.regularContribution)
            }
          />
        ) : (
          <>
            <InfoRow
              label={translateKey(en.edir.penaltyFeeType)}
              value={obligationTypeName(
                obligation.type,
                obligation.reason,
                context.contributions.index.customObligationAmounts,
              )}
            />
            <InfoRow
              label={translateKey(
                en.edir.contributions.reason2,
                "edir.contributions.reason2",
              )}
              value={obligation.reason || "-"}
            />
          </>
        )}
        {obligation.periodStart && obligation.periodEnd ? (
          <InfoRow
            label={translateKey(en.edir.contributions.period)}
            value={`${formatDate(obligation.periodStart)} – ${formatDate(obligation.periodEnd)}`}
          />
        ) : null}
        <InfoRow
          label={translateKey(en.edir.contributions.dueDate)}
          value={`${formatDate(obligation.dueDate)}${obligation.collectionTime ? ` · ${obligation.collectionTime}` : ""}`}
        />
        <InfoRow
          label={translateKey(
            en.edir.contributions.amountEtb,
            "edir.contributions.amountEtb",
          )}
          value={formatEtb(obligation.amount)}
        />
        <InfoRow
          label={translateKey(en.edir.contributions.paidSoFar)}
          value={formatEtb(obligation.allocatedAmount)}
        />
        {outstanding > 0 ? (
          <InfoRow
            label={translateKey(en.edir.contributions.remainingAmount)}
            value={formatEtb(outstanding)}
          />
        ) : null}
      </View>

      {pendingRequest ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.secondaryContainer,
              borderColor: colors.secondaryContainer,
            },
          ]}
        >
          <Text
            disableTranslation
            style={[
              styles.sectionTitle,
              { color: colors.onSecondaryContainer },
            ]}
          >
            {translateKey(en.edir.contributions.pendingPaymentRequest)}
          </Text>
          <InfoRow
            label={translateKey(en.edir.contributions.amountSubmitted)}
            value={formatEtb(pendingRequest.amount)}
          />
          <InfoRow
            label={translateKey(en.edir.contributions.paymentMethod)}
            value={paymentMethodLabel(pendingRequest.paymentMethod)}
          />
          <InfoRow
            label={translateKey(en.edir.contributions.datePaid)}
            value={formatDate(pendingRequest.paidAt)}
          />
          {pendingRequest.externalReference ? (
            <InfoRow
              label={translateKey(en.common.reference)}
              value={pendingRequest.externalReference}
            />
          ) : null}
          {pendingRequest.memberNote ? (
            <InfoRow
              label={translateKey(en.edir.contributions.memberNote)}
              value={pendingRequest.memberNote}
            />
          ) : null}
          {pendingRequest.evidenceFileId ? (
            <EvidencePreview
              tenantId={context.scope.tenantId}
              fileId={pendingRequest.evidenceFileId}
              filename={pendingRequest.evidenceFilename}
            />
          ) : null}
        </View>
      ) : null}

      <PaymentHistory
        tenantId={context.scope.tenantId}
        payments={obligation.payments}
      />

      {canRecord && pendingRequest ? (
        <Button
          title={translateKey(en.edir.contributions.reviewPayment)}
          onPress={() => openReviewPaymentRequest(pendingRequest.requestId)}
          style={styles.action}
        />
      ) : canRecord && outstanding > 0 ? (
        <Button
          title={translateKey(en.edir.contributions.recordPayment)}
          onPress={openRecordPayment}
          style={styles.action}
        />
      ) : null}
      {canRemoveFeeMember ? (
        <Button
          title={translateKey(en.edir.contributions.removeFeeMemberFromFee)}
          onPress={confirmRemoveFeeMember}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.error}
          disabled={removingFeeMember}
          loading={removingFeeMember}
          style={{ ...styles.action, borderColor: colors.error }}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 4,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 6,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
  sectionTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
    marginBottom: 4,
  },
  caption: {
    fontSize: scale(11),
  },
  action: {
    marginBottom: 0,
  },
});
