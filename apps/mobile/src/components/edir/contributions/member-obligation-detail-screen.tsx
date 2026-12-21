import { InfoRow, WorkspaceMessage } from "@/src/components/common/workspace-components";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { EvidencePreview } from "./evidence-preview";
import { PaymentHistory } from "./payment-history";
import { PaymentStatusBadge } from "./payment-status-badge";
import type { MemberContributionRouteContext } from "./member-contribution-route-shell";
import { MemberPaymentRequestForm } from "./member-payment-request-form";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  formatDate,
  formatEtb,
  intervalName,
  obligationTypeName,
  paymentMethodLabel,
  paymentStatusFor,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export function MemberObligationDetailScreen({
  context,
  obligationId,
}: {
  context: MemberContributionRouteContext;
  obligationId: string;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const obligation = context.data.obligations.find(
    (item) => item.obligationId === obligationId,
  );
  if (!obligation) {
    return (
      <WorkspaceMessage
        title={translateKey(
          en.edir.contributions.contributionUnavailable,
        )}
        description={translateKey(
          en.edir.contributions.thisContributionRecordCouldNotBeFound,
        )}
      />
    );
  }

  const requests = context.data.paymentRequests.filter(
    (request) =>
      request.obligationId === obligationId && request.status === "PENDING",
  );
  const pendingAmount = requests.reduce(
    (total, request) => total + Number(request.amount),
    0,
  );
  const outstanding = Number(obligation.outstandingAmount);
  const requestableAmount = Math.max(0, outstanding - pendingAmount);
  const status = paymentStatusFor(
    obligation,
    new Map([[obligationId, requests]]),
  );
  const isContribution = obligation.type === "REGULAR_CONTRIBUTION";
  const interval = intervalName(
    obligation.scheduleInterval ?? null,
    obligation.scheduleCustomIntervalDays,
  );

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
              {obligation.workspaceName ? ` · ${obligation.workspaceName}` : ""}
            </Text>
          </View>
          <PaymentStatusBadge status={status} />
        </View>
        {isContribution ? (
          <InfoRow
            label={translateKey(en.tabs.contribution)}
            value={
              interval
                ? `${interval} ${translateKey(en.edir.contributions.contribution)}`
                : translateKey(en.edir.contributions.regularContribution)
            }
          />
        ) : (
          <>
            <InfoRow
              label={translateKey(en.edir.penaltyFeeType)}
              value={obligationTypeName(obligation.type, obligation.reason)}
            />
            <InfoRow
              label={translateKey(en.edir.contributions.reason2)}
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
          label={translateKey(en.edir.contributions.amountEtb)}
          value={formatEtb(obligation.amount)}
        />
        <InfoRow
          label={translateKey(en.edir.contributions.paidSoFar)}
          value={formatEtb(obligation.allocatedAmount)}
        />
        <InfoRow
          label={translateKey(en.edir.contributions.remainingAmount)}
          value={formatEtb(outstanding)}
        />
        {pendingAmount > 0 ? (
          <InfoRow
            label={translateKey(en.edir.contributions.pendingRequestAmount)}
            value={formatEtb(pendingAmount)}
          />
        ) : null}
        {requestableAmount > 0 ? (
          <InfoRow
            label={translateKey(en.edir.contributions.availableToReport)}
            value={formatEtb(requestableAmount)}
          />
        ) : null}
      </View>

      {requests.map((request) => (
        <View
          key={request.requestId}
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
            value={formatEtb(request.amount)}
          />
          <InfoRow
            label={translateKey(en.edir.contributions.paymentMethod)}
            value={paymentMethodLabel(request.paymentMethod)}
          />
          <InfoRow
            label={translateKey(en.edir.contributions.datePaid)}
            value={formatDate(request.paidAt)}
          />
          {request.externalReference ? (
            <InfoRow
              label={translateKey(en.common.reference)}
              value={request.externalReference}
            />
          ) : null}
          {request.memberNote ? (
            <InfoRow
              label={translateKey(en.edir.contributions.memberNote)}
              value={request.memberNote}
            />
          ) : null}
          {request.evidenceFileId ? (
            <EvidencePreview
              tenantId={context.tenantId}
              fileId={request.evidenceFileId}
              filename={request.evidenceFilename}
            />
          ) : null}
        </View>
      ))}

      <PaymentHistory
        tenantId={context.tenantId}
        payments={obligation.payments}
      />
      {requestableAmount > 0 ? (
        <Button
          title={translateKey(en.edir.contributions.requestPayment)}
          onPress={() =>
            openBottomSheet({
              title: translateKey(en.edir.contributions.requestPayment),
              snapPoints: "auto",
              fitToContents: true,
              scrollableContent: true,
              keyboardBehavior: "extend",
              showCloseIcon: true,
              containerStyle: {
                header: { paddingHorizontal: 10 },
                body: { paddingHorizontal: 10 },
              },
              children: (
                <MemberPaymentRequestForm
                  tenantId={context.tenantId}
                  obligation={obligation}
                  maxAmount={requestableAmount}
                  bottomSheetMode
                  onDone={closeBottomSheet}
                />
              ),
            })
          }
          style={styles.action}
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
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  caption: {
    fontSize: scale(11),
  },
  sectionTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  action: {
    marginTop: 4,
  },
});
