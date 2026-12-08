import {
  InfoRow,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { ContributionRouteContext } from "./contribution-route-shell";
import {
  openRecordContributionPayment,
  openReviewPaymentRequest,
} from "./contribution-routes";
import { EvidencePreview } from "./evidence-preview";
import { PaymentHistory } from "./payment-history";
import { PaymentStatusBadge } from "./payment-status-badge";
import {
  formatDate,
  formatEtb,
  intervalName,
  obligationTypeName,
  paymentMethodLabel,
  paymentStatusFor,
} from "./types";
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

  const status = paymentStatusFor(obligation, pending);
  const pendingRequest = pending.get(obligation.obligationId)?.[0] ?? null;
  const outstanding = Number(obligation.outstandingAmount);
  const canRecord = context.actions.recordContributions === true;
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
            </Text>
          </View>
          <PaymentStatusBadge status={status} />
        </View>
        {isContribution ? (
          <InfoRow
            label={translateKey(en.tabs.contribution)}
            value={
              interval
                ? `${interval} contribution`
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
          onPress={() => openRecordContributionPayment(obligation.obligationId)}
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
