import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import {
  Banner,
  IconTile,
  Pill,
  toneColors,
} from "@/src/components/ui/design-kit";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { CalendarDays, Check, Hourglass } from "lucide-react-native";
import { EvidencePreview } from "./evidence-preview";
import { ExpandableText } from "@/src/components/ui/expandable-text";
import { PaymentHistory } from "./payment-history";
import type { MemberContributionRouteContext } from "./member-contribution-route-shell";
import { openMemberPaymentRequest } from "./contribution-routes";
import {
  formatDate as formatEthiopianDate,
  intervalName,
  paymentMethodLabel,
  paymentStatusFor,
  type PaymentRequest,
} from "./types";
import {
  amount,
  feeTitle,
  feeVisual,
  isCancelled,
  longDate,
  paidOf,
  periodTitle,
  statusVisual,
} from "./member-obligation-ui";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

function Panel({
  children,
  tone,
}: {
  children: React.ReactNode;
  tone?: { bg: string; border: string };
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: tone?.bg ?? colors.surface,
          borderColor: tone?.border ?? colors.outlineVariant,
        },
      ]}
    >
      {children}
    </View>
  );
}

/** Label on the left, value (and an optional second line) on the right. */
function Row({
  label,
  value,
  sub,
  divider = true,
  valueColor,
}: {
  label: string;
  value: string;
  sub?: string;
  divider?: boolean;
  valueColor?: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.row,
        divider
          ? {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.outlineVariant,
            }
          : null,
      ]}
    >
      <Text
        disableTranslation
        style={[styles.rowLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <View style={styles.rowValueBox}>
        <Text
          disableTranslation
          style={[styles.rowValue, { color: valueColor ?? colors.onSurface }]}
        >
          {value}
        </Text>
        {sub ? (
          <Text
            disableTranslation
            style={[styles.rowSub, { color: colors.primary }]}
          >
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function ReviewSteps() {
  const theme = useTheme();
  const { colors } = theme;
  const success = toneColors(theme, "success").fg;
  const warning = toneColors(theme, "warning").fg;
  const steps = [
    {
      label: tr(en.edir.contributions.stepSubmitted),
      color: success,
      done: true,
    },
    {
      label: tr(en.edir.contributions.stepUnderReview),
      color: warning,
      done: false,
    },
    {
      label: tr(en.edir.contributions.stepConfirmed),
      color: colors.outline,
      done: false,
    },
  ];
  return (
    <View style={styles.steps}>
      {steps.map((step, index) => (
        <View key={step.label} style={styles.step}>
          <View style={styles.stepTrack}>
            <View
              style={[
                styles.stepLine,
                {
                  backgroundColor:
                    index === 0 ? "transparent" : steps[index - 1]!.color,
                },
              ]}
            />
            <View
              style={[
                styles.stepDot,
                {
                  backgroundColor: step.done ? step.color : colors.surface,
                  borderColor: step.color,
                },
              ]}
            >
              {step.done ? (
                <Check size={9} color={colors.surface} strokeWidth={3} />
              ) : null}
            </View>
            <View
              style={[
                styles.stepLine,
                {
                  backgroundColor:
                    index === steps.length - 1 ? "transparent" : step.color,
                },
              ]}
            />
          </View>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[
              styles.stepLabel,
              {
                color: index === 1 ? warning : colors.onSurfaceVariant,
                fontFamily:
                  index === 1 ? "PlusJakartaSansBold" : "PlusJakartaSans",
              },
            ]}
          >
            {step.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A payment the member reported that the administrator has not reviewed yet. */
function InReviewCard({
  tenantId,
  request,
}: {
  tenantId: string;
  request: PaymentRequest;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const warning = toneColors(theme, "warning");
  const submitted = new Date(request.submittedAt);
  const submittedLabel = Number.isNaN(submitted.getTime())
    ? longDate(request.paidAt)
    : `${longDate(request.submittedAt)} · ${String(submitted.getHours()).padStart(2, "0")}:${String(submitted.getMinutes()).padStart(2, "0")}`;
  return (
    <View
      style={[
        styles.panel,
        styles.review,
        {
          backgroundColor: colors.surface,
          borderColor: colors.outlineVariant,
          borderLeftColor: warning.fg,
        },
      ]}
    >
      <View style={styles.reviewHead}>
        <IconTile icon={Hourglass} tone="warning" size={34} />
        <View style={styles.reviewCopy}>
          <Text
            disableTranslation
            style={[styles.panelTitle, { color: colors.onSurface }]}
          >
            {tr(en.edir.contributions.paymentInReview)}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.reviewSub, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.edir.contributions.submittedOn, { date: submittedLabel })}
          </Text>
        </View>
        <Text
          disableTranslation
          style={[styles.reviewAmount, { color: warning.fg }]}
        >
          {`${amount(request.amount)} ETB`}
        </Text>
      </View>

      <ReviewSteps />

      <View>
        <Row
          divider={false}
          label={tr(en.edir.contributions.paymentMethod)}
          value={paymentMethodLabel(request.paymentMethod)}
        />
        <Row
          label={tr(en.edir.contributions.datePaid)}
          value={longDate(request.paidAt)}
        />
        {request.externalReference ? (
          <Row
            label={tr(en.edir.contributions.transactionId)}
            value={request.externalReference}
          />
        ) : null}
      </View>

      {request.memberNote ? (
        <View
          style={[
            styles.quote,
            {
              backgroundColor: colors.surfaceVariant,
              borderLeftColor: colors.outline,
            },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.quoteLabel, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.edir.contributions.memberNote)}
          </Text>
          <Text
            disableTranslation
            style={[styles.quoteText, { color: colors.onSurface }]}
          >
            {request.memberNote}
          </Text>
        </View>
      ) : null}

      {request.evidenceFileId ? (
        <EvidencePreview
          tenantId={tenantId}
          fileId={request.evidenceFileId}
          filename={request.evidenceFilename}
        />
      ) : null}

      <Text
        disableTranslation
        style={[styles.reviewFoot, { color: colors.onSurfaceVariant }]}
      >
        {tr(en.edir.contributions.inReviewFootnote)}
      </Text>
    </View>
  );
}

export function MemberObligationDetailScreen({
  context,
  obligationId,
}: {
  context: MemberContributionRouteContext;
  obligationId: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  const obligation = context.data.obligations.find(
    (item) => item.obligationId === obligationId,
  );
  if (!obligation) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <Header
          title={translateKey(en.edir.contributions.paymentDetails)}
          showBackIcon
        />
        <WorkspaceMessage
          title={translateKey(en.edir.contributions.contributionUnavailable)}
          description={translateKey(
            en.edir.contributions.thisContributionRecordCouldNotBeFound,
          )}
        />
      </View>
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
  const total = Number(obligation.amount) || 0;
  const outstanding = Number(obligation.outstandingAmount) || 0;
  const paid = paidOf(obligation);
  const cancelled = isCancelled(obligation);
  const canRequest = obligation.canRequestPayment !== false && !cancelled;
  const requestableAmount = canRequest
    ? Math.max(0, outstanding - pendingAmount)
    : 0;
  const status = paymentStatusFor(
    obligation,
    new Map([[obligationId, requests]]),
  );
  const visual = statusVisual(obligation, status);
  const isContribution = obligation.type === "REGULAR_CONTRIBUTION";
  const fee = isContribution ? null : feeVisual(obligation);
  const interval = intervalName(
    obligation.scheduleInterval ?? null,
    obligation.scheduleCustomIntervalDays,
  );
  const title = isContribution ? periodTitle(obligation) : feeTitle(obligation);
  // A custom fee's name is already the title; show only the rest of the reason.
  const reasonDetail = (obligation.reason ?? "")
    .replace(/^[^:]{1,60}:\s/, "")
    .trim();
  const success = toneColors(theme, "success").fg;
  const warning = toneColors(theme, "warning");

  const openPaymentRequest = () =>
    openMemberPaymentRequest(obligation.obligationId);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        showBackIcon
        title={
          <View style={styles.headerTitle}>
            <IconTile
              icon={fee?.icon ?? CalendarDays}
              tone={fee?.tone ?? visual.tone}
              size={32}
              onHero
            />
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.headerText, { color: colors.onPrimary }]}
            >
              {title}
            </Text>
          </View>
        }
        headerRight={
          <View style={styles.headerStatus}>
            <Pill label={visual.label} tone={visual.tone} solid />
          </View>
        }
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Panel>
          <View>
            <Row
              divider={false}
              label={tr(en.edir.contributions.dueDate)}
              value={`${longDate(obligation.dueDate)}${obligation.collectionTime ? ` · ${obligation.collectionTime}` : ""}`}
              sub={formatEthiopianDate(obligation.dueDate)}
            />
            <Row
              label={tr(en.edir.contributions.amountToPay)}
              value={`${amount(cancelled ? 0 : outstanding)} ETB`}
              valueColor={
                !cancelled && outstanding > 0 ? colors.error : undefined
              }
            />
            {paid > 0 ? (
              <Row
                label={tr(en.edir.contributions.paidSoFar)}
                value={`${amount(paid)} of ${amount(total)} ETB`}
              />
            ) : null}
            {isContribution && interval ? (
              <Row
                label={tr(en.edir.contributions.schedule)}
                value={interval}
              />
            ) : null}
            {obligation.periodStart && obligation.periodEnd ? (
              <Row
                label={tr(en.edir.contributions.period)}
                value={`${longDate(obligation.periodStart)} – ${longDate(obligation.periodEnd)}`}
              />
            ) : null}
            {!isContribution && reasonDetail && reasonDetail.length <= 28 ? (
              <Row
                label={tr(en.edir.contributions.reason2)}
                value={reasonDetail}
              />
            ) : null}
            {!isContribution && reasonDetail && reasonDetail.length > 28 ? (
              <View
                style={[
                  styles.block,
                  {
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.outlineVariant,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.rowLabel, { color: colors.onSurfaceVariant }]}
                >
                  {tr(en.edir.contributions.reason2)}
                </Text>
                <ExpandableText
                  text={reasonDetail}
                  style={[styles.blockText, { color: colors.onSurface }]}
                />
              </View>
            ) : null}
          </View>
        </Panel>

        {requests.map((request) => (
          <InReviewCard
            key={request.requestId}
            tenantId={context.tenantId}
            request={request}
          />
        ))}

        {cancelled ? (
          <Banner
            compact
            tone="neutral"
            message={tr(en.edir.contributions.obligationCancelledNote)}
          />
        ) : !canRequest && outstanding > 0 ? (
          <Banner
            compact
            message={tr(en.edir.contributions.onlyHeadCanRequestPayment)}
          />
        ) : null}
        <PaymentHistory
          tenantId={context.tenantId}
          payments={obligation.payments}
        />
      </ScrollView>
      {requestableAmount > 0 ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
              paddingBottom: 8 + insets.bottom,
            },
          ]}
        >
          <Button
            title={tr(en.edir.contributions.payAmountEtb, {
              amount: amount(requestableAmount),
            })}
            mode={buttonMode.CONTAINED}
            onPress={openPaymentRequest}
            style={styles.footerButtonBox}
            contentStyle={styles.footerButton}
            labelStyle={styles.footerLabel}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 12, paddingBottom: 24, gap: 10 },
  panel: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  headerTitle: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerText: {
    flexShrink: 1,
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
  headerStatus: { paddingRight: 12 },
  block: { paddingVertical: 9, gap: 4 },
  blockText: { fontSize: scale(11.5), lineHeight: scale(16) },
  panelTitle: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 9,
  },
  rowLabel: { fontSize: scale(11) },
  rowValueBox: { flex: 1, alignItems: "flex-end", gap: 1 },
  rowValue: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "right",
  },
  rowSub: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "right",
  },
  review: { borderLeftWidth: 4 },
  reviewHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  reviewCopy: { flex: 1, minWidth: 0, gap: 1 },
  reviewSub: { fontSize: scale(10.5) },
  reviewAmount: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  steps: { flexDirection: "row" },
  step: { flex: 1, alignItems: "center", gap: 4 },
  stepTrack: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "stretch",
  },
  stepLine: { flex: 1, height: 2 },
  stepDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  stepLabel: { fontSize: scale(9.5) },
  quote: { borderLeftWidth: 3, borderRadius: 8, padding: 10, gap: 2 },
  quoteLabel: { fontSize: scale(9.5), fontFamily: "PlusJakartaSansSemiBold" },
  quoteText: { fontSize: scale(11), lineHeight: scale(16) },
  reviewFoot: { fontSize: scale(10), lineHeight: scale(14) },
  footerButton: { height: 36 },
  footerButtonBox: { marginBottom: 0 },
  footerLabel: { fontSize: scale(12) },
  footer: {
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
