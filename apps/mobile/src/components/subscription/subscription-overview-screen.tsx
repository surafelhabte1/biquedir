import { Index as Header } from "@/src/components/common/header";
import { StatusIndicator } from "@/src/components/common/status";
import { Text } from "@/src/components/ui/text";
import Button, { buttonMode } from "@/src/components/ui/button";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useState } from "react";
import { PaymentDetailsFields } from "./payment-details-fields";
import type {
  PaymentDetails,
  SubscriptionRequestHistory,
  SubscriptionScope,
  TenantSubscriptionOverview,
} from "./types";
import {
  formatEtb,
  formatSubscriptionDate,
  todayInEthiopia,
  validPaymentDate,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const initialPaymentDetails = (): PaymentDetails => ({
  paymentMethod: "CASH",
  paymentDate: todayInEthiopia(),
  paymentReference: "",
  evidenceFileId: "",
  note: "",
});

function InfoRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.infoRow, { borderTopColor: colors.outlineVariant }]}>
      <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
        {label}
      </Text>
      <Text
        style={[
          styles.infoValue,
          { color: colors.onSurface },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function periodProgress(startedAt: string, expiresAt: string, asOf: string) {
  const start = new Date(startedAt).getTime();
  const end = new Date(expiresAt).getTime();
  const now = new Date(asOf).getTime();
  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    !Number.isFinite(now) ||
    end <= start
  ) {
    return null;
  }
  const percent = Math.max(0, Math.min(100, ((now - start) / (end - start)) * 100));
  const days = Math.ceil((end - now) / 86_400_000);
  const remaining =
    days < 0
      ? en.subscription.expiredDaysAgo.replace("{{count}}", String(Math.abs(days)))
      : days === 0
        ? en.subscription.expiresToday
        : en.subscription.daysRemaining.replace("{{count}}", String(days));
  return { percent, remaining };
}

function UsageMeter({
  label,
  used,
  limit,
  remaining,
}: {
  label: string;
  used: number;
  limit: number | null;
  remaining: number | null;
}) {
  const { colors } = useTheme();
  const progress =
    limit === null || limit <= 0 ? 0 : Math.min(1, used / limit);
  return (
    <View style={styles.usage}>
      <View style={styles.usageLine}>
        <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
          {label}
        </Text>
        <Text style={{ color: colors.onSurface, fontSize: scale(11) }}>
          {used.toLocaleString()} /{" "}
          {limit === null
            ? translateKey(en.subscription.unlimited)
            : limit.toLocaleString()}
        </Text>
      </View>
      {remaining !== null ? (
        <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
          {`${remaining.toLocaleString()} remaining`}
        </Text>
      ) : null}
      {limit !== null ? (
        <View
          style={[
            styles.meterTrack,
            { backgroundColor: colors.surfaceVariant },
          ]}
        >
          <View
            style={[
              styles.meterFill,
              {
                backgroundColor: colors.primary,
                width: `${progress * 100}%`,
              },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

function RequestHistory({
  requests,
}: {
  requests: SubscriptionRequestHistory[];
}) {
  const { colors } = useTheme();
  if (!requests.length) return null;
  return (
    <View style={styles.history}>
      <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
        {translateKey(en.subscription.requestStatus)}
      </Text>
      {requests.map((request) => (
        <View
          key={request.requestId}
          style={[
            styles.historyCard,
            { borderColor: colors.outlineVariant },
          ]}
        >
          <View style={styles.historyHeader}>
            <StatusIndicator status={request.status} />
            <Text style={[styles.historyType, { color: colors.onSurface }]}>
              {request.requestType === "CAPACITY_ADDON"
                ? translateKey(en.subscription.capacityIncrease)
                : request.requestType === "RENEWAL"
                  ? translateKey(en.subscription.planRenewal)
                  : translateKey(en.subscription.planRequest)}
            </Text>
          </View>
          {request.requestType === "CAPACITY_ADDON" ? (
            <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
              {[
                request.memberCapacityAdded > 0
                  ? `${translateKey(en.subscription.additionalMembers)} +${request.memberCapacityAdded}`
                  : null,
                request.participantCapacityAdded > 0
                  ? `${translateKey(en.subscription.additionalParticipants)} +${request.participantCapacityAdded}`
                  : null,
                request.smsCapacityAdded > 0
                  ? `${translateKey(en.subscription.additionalSms)} +${request.smsCapacityAdded}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          ) : null}
          <Text style={{ color: colors.onSurface, fontSize: scale(11) }}>
            {translateKey(en.subscription.paymentAmount)}:{" "}
            {formatEtb(request.amountEtb)}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
            {translateKey(en.subscription.submitted)}:{" "}
            {formatSubscriptionDate(request.submittedAt)}
            {request.reviewedAt
              ? ` · ${translateKey(en.subscription.reviewedAt)}: ${formatSubscriptionDate(request.reviewedAt)}`
              : ""}
          </Text>
          {request.reviewNote ? (
            <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
              {translateKey(en.subscription.reviewNote)}: {request.reviewNote}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

function SubscriptionCard({
  overview,
  subscription,
  onRenew,
  busy,
}: {
  overview: TenantSubscriptionOverview;
  subscription: TenantSubscriptionOverview["subscriptions"][number];
  onRenew: () => void;
  busy: boolean;
}) {
  const { colors } = useTheme();
  const plan = subscription.plan;
  const period = plan?.expiresAt
    ? periodProgress(plan.startedAt, plan.expiresAt, overview.asOf)
    : null;
  const pendingRequest = subscription.requestHistory.some(
    (request) => request.status === "PENDING",
  );
  const renewal = subscription.renewal;
  const name = subscription.cycleName ?? subscription.workspaceName;
  const availablePlans = () =>
    router.push({
      pathname: "/subscription/available-plans",
      params: {
        workspaceId: subscription.workspaceId,
        ...(subscription.cycleId ? { cycleId: subscription.cycleId } : {}),
      },
    });

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <View style={styles.cardHeading}>
        <View style={styles.cardTitleWrap}>
          <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
            {name}
          </Text>
          {subscription.workspaceStatus ? (
            <StatusIndicator status={subscription.workspaceStatus} />
          ) : null}
          {subscription.cycleStatus ? (
            <StatusIndicator status={subscription.cycleStatus} />
          ) : null}
        </View>
        <View style={styles.actions}>
          {overview.product === "EDIR" && plan ? (
            <Button
              title={translateKey(en.subscription.renewPlan)}
              onPress={onRenew}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
              disabled={
                !renewal?.available ||
                !renewal.planId ||
                pendingRequest ||
                busy
              }
              style={styles.actionButton}
              labelStyle={styles.buttonLabel}
            />
          ) : null}
          <Button
            title={translateKey(en.subscription.availablePlans)}
            onPress={availablePlans}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
            disabled={busy || (overview.product === "EQUB" && !subscription.cycleId)}
            style={styles.actionButton}
            labelStyle={styles.buttonLabel}
          />
        </View>
      </View>

      {pendingRequest ? (
        <View
          style={[
            styles.notice,
            {
              backgroundColor: colors.secondaryContainer,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <Text style={{ color: colors.onSecondaryContainer, fontSize: scale(11) }}>
            {translateKey(en.subscription.pendingRequest)}
          </Text>
        </View>
      ) : null}

      {plan ? (
        <>
          <View style={styles.planHeading}>
            <View style={styles.planNameWrap}>
              <Text style={[styles.planName, { color: colors.onSurface }]}>
                {plan.tierName ?? plan.planName}
              </Text>
              {plan.tierName && plan.tierName !== plan.planName ? (
                <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
                  {plan.planName}
                </Text>
              ) : null}
            </View>
            <View style={styles.price}>
              <Text style={[styles.priceValue, { color: colors.onSurface }]}>
                {formatEtb(plan.priceEtb)}
              </Text>
              <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
                {plan.billingMode === "PER_ROUND"
                  ? translateKey(en.subscription.perRound)
                  : plan.billingInterval === "PER_CYCLE"
                    ? translateKey(en.subscription.perCycle)
                    : plan.billingInterval === "YEARLY"
                      ? translateKey(en.subscription.perYear)
                      : translateKey(en.subscription.perMonth)}
              </Text>
            </View>
          </View>
          {plan.description ? (
            <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
              {plan.description}
            </Text>
          ) : null}
          <View style={styles.details}>
            <InfoRow
              label={translateKey(en.subscription.assignedOn)}
              value={formatSubscriptionDate(plan.startedAt)}
            />
            {overview.product === "EDIR" ? (
              <>
                <InfoRow
                  label={translateKey(en.subscription.maximumActiveMembers)}
                  value={
                    plan.memberLimit === null
                      ? translateKey(en.subscription.unlimited)
                      : plan.memberLimit.toLocaleString()
                  }
                />
                {plan.maxTenureYears !== null ? (
                  <InfoRow
                    label={translateKey(en.subscription.maximumEdirAge)}
                    value={`${plan.maxTenureYears} years`}
                  />
                ) : null}
                <InfoRow
                  label={translateKey(
                    plan.billingInterval === "YEARLY"
                      ? en.subscription.includedSmsYear
                      : en.subscription.includedSmsMonth,
                  )}
                  value={
                    plan.includedSms === null
                      ? translateKey(en.subscription.unlimited)
                      : plan.includedSms.toLocaleString()
                  }
                />
              </>
            ) : (
              <>
                <InfoRow
                  label={translateKey(en.subscription.maximumParticipants)}
                  value={
                    plan.participantLimit === null
                      ? translateKey(en.subscription.unlimited)
                      : plan.participantLimit.toLocaleString()
                  }
                />
                <InfoRow
                  label={translateKey(en.subscription.cycleFrequency)}
                  value={
                    plan.cycleFrequency === "DAILY_WEEKLY"
                      ? "Daily / weekly"
                      : plan.cycleFrequency === "MONTHLY_BIWEEKLY"
                        ? "Monthly / bi-weekly"
                        : plan.cycleFrequency ?? "-"
                  }
                />
                <InfoRow
                  label={translateKey(en.subscription.maximumCyclePool)}
                  value={
                    plan.maxPoolEtb === null
                      ? translateKey(en.subscription.unlimited)
                      : formatEtb(plan.maxPoolEtb)
                  }
                />
                <InfoRow
                  label={translateKey(en.subscription.includedSmsCycle)}
                  value={
                    plan.includedSms === null
                      ? translateKey(en.subscription.unlimited)
                      : plan.includedSms.toLocaleString()
                  }
                />
              </>
            )}
          </View>
          {period ? (
            <View style={styles.usage}>
              <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
                {period.remaining}
              </Text>
              <View
                style={[
                  styles.meterTrack,
                  { backgroundColor: colors.surfaceVariant },
                ]}
              >
                <View
                  style={[
                    styles.meterFill,
                    {
                      backgroundColor: colors.primary,
                      width: `${period.percent}%`,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}

          <View style={styles.usageSection}>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
              {translateKey(en.subscription.planUsage)}
            </Text>
            {overview.product === "EDIR" ? (
              <>
                <UsageMeter
                  label={translateKey(en.subscription.activeMembers)}
                  used={plan.usage?.activeMembers ?? 0}
                  limit={plan.memberLimit}
                  remaining={plan.usage?.remainingMembers ?? null}
                />
                <UsageMeter
                  label={translateKey(
                    plan.billingInterval === "YEARLY"
                      ? en.subscription.smsThisYear
                      : en.subscription.smsThisMonth,
                  )}
                  used={plan.usage?.smsUsedThisPeriod ?? 0}
                  limit={plan.includedSms}
                  remaining={plan.usage?.smsRemainingThisPeriod ?? null}
                />
              </>
            ) : (
              <>
                <UsageMeter
                  label={translateKey(en.subscription.activeParticipants)}
                  used={plan.usage?.activeParticipants ?? 0}
                  limit={plan.participantLimit}
                  remaining={plan.usage?.remainingParticipants ?? null}
                />
                {plan.includedSms !== null ? (
                  <UsageMeter
                    label={translateKey(en.subscription.smsThisCycle)}
                    used={plan.usage?.smsUsedThisCycle ?? 0}
                    limit={plan.includedSms}
                    remaining={plan.usage?.smsRemainingThisCycle ?? null}
                  />
                ) : null}
              </>
            )}
          </View>

          {overview.product === "EQUB" && plan.billingMode === "PER_ROUND" ? (
            <View style={styles.usageSection}>
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
                {translateKey(en.subscription.roundPayments)}
              </Text>
              {plan.installments.length ? (
                plan.installments.map((installment) => (
                  <View
                    key={installment.installmentId}
                    style={[
                      styles.installment,
                      { borderColor: colors.outlineVariant },
                    ]}
                  >
                    <View style={styles.historyHeader}>
                      <Text style={{ color: colors.onSurface, fontSize: scale(11) }}>
                        {`Payment ${installment.installmentNo}`}
                      </Text>
                      <StatusIndicator status={installment.status} />
                    </View>
                    <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
                      {installment.dueAt
                        ? formatSubscriptionDate(installment.dueAt)
                        : installment.dueAfterRound > 0
                          ? `After draw ${installment.dueAfterRound}`
                          : translateKey(en.subscription.dueAtCycleRequest)}
                    </Text>
                    <Text style={{ color: colors.onSurface, fontSize: scale(11) }}>
                      {formatEtb(installment.amountEtb)}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
                  {translateKey(en.subscription.installmentsWillShowWhenActivated)}
                </Text>
              )}
            </View>
          ) : null}

          <View style={styles.details}>
            <InfoRow
              label={translateKey(en.subscription.subscriptionPeriod)}
              value={
                plan.expiresAt
                  ? formatSubscriptionDate(plan.expiresAt)
                  : translateKey(en.subscription.cycleEndDateNotSet)
              }
            />
          </View>
          {plan.includedFeatures.length ? (
            <View style={styles.usageSection}>
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
                {translateKey(en.subscription.planFeatures)}
              </Text>
              {plan.includedFeatures.map((feature) => (
                <Text
                  key={feature.key}
                  style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
                >
                  • {feature.label}
                </Text>
              ))}
            </View>
          ) : null}
        </>
      ) : (
        <View style={styles.emptyPlan}>
          <Text style={[styles.planName, { color: colors.onSurface }]}>
            {translateKey(en.subscription.noActiveSubscriptionPlan)}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
            {translateKey(en.subscription.contactAdministrator)}
          </Text>
        </View>
      )}

      <RequestHistory requests={subscription.requestHistory} />

    </View>
  );
}

function RenewalRequestForm({
  scope,
  subscription,
  onCancel,
  onSubmit,
}: {
  scope: SubscriptionScope;
  subscription: TenantSubscriptionOverview["subscriptions"][number];
  onCancel: () => void;
  onSubmit: (
    payment: PaymentDetails,
    setError: (message: string) => void,
  ) => Promise<boolean>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [payment, setPayment] = useState(initialPaymentDetails);
  const [paymentUploading, setPaymentUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (submitting || paymentUploading) return;
    setSubmitting(true);
    let succeeded = false;
    try {
      succeeded = await onSubmit(payment, setError);
    } finally {
      setSubmitting(false);
    }
    if (succeeded) closeBottomSheet();
  };

  return (
    <View style={styles.sheetForm}>
      {subscription.renewal?.amountEtb ? (
        <Text style={[styles.priceValue, { color: colors.onSurface }]}>
          {translateKey(en.subscription.paymentAmount)}:{" "}
          {formatEtb(subscription.renewal.amountEtb)}
        </Text>
      ) : null}
      <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
        {translateKey(en.subscription.renewalDescription)}
      </Text>
      <PaymentDetailsFields
        tenantId={scope.tenantId}
        value={payment}
        onChange={setPayment}
        bottomSheetInput
        disabled={submitting}
        uploading={paymentUploading}
        onUploadingChange={setPaymentUploading}
      />
      {error ? (
        <Text style={{ color: colors.error, fontSize: scale(11) }}>
          {error}
        </Text>
      ) : null}
      <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
        {translateKey(en.subscription.renewalPeriodHelp)}
      </Text>
      <View style={styles.formActions}>
        <Button
          title={translateKey(en.subscription.cancel)}
          onPress={onCancel}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.primary}
          disabled={submitting || paymentUploading}
          style={styles.formButton}
        />
        <Button
          title={translateKey(en.subscription.submitRenewal)}
          onPress={() => void submit()}
          loading={submitting}
          disabled={submitting || paymentUploading}
          style={styles.formButton}
        />
      </View>
    </View>
  );
}

export function SubscriptionOverviewScreen({
  scope,
}: {
  scope: SubscriptionScope;
}) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const query = useQuery({
    queryKey: [
      "subscription-overview",
      scope.tenantId,
      scope.product,
      scope.workspaceId,
    ],
    queryFn: () =>
      apiRequest<TenantSubscriptionOverview>(
        `/api/platform/tenants/${encodeURIComponent(scope.tenantId)}/subscription?product=${scope.product}&workspaceId=${encodeURIComponent(scope.workspaceId)}`,
        { suppressGlobalErrorToast: true },
      ),
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const submitRenewal = async (
    subscription: TenantSubscriptionOverview["subscriptions"][number],
    payment: PaymentDetails,
    setFormError: (message: string) => void,
  ): Promise<boolean> => {
    if (
      !subscription?.plan ||
      !subscription.renewal?.planId ||
      !subscription.renewal.available ||
      busy
    ) {
      return false;
    }
    if (!validPaymentDate(payment.paymentDate)) {
      setFormError("Enter a valid payment date in YYYY-MM-DD format.");
      return false;
    }

    setBusy(true);
    setFormError("");
    try {
      await apiRequest(
        `/api/platform/tenants/${encodeURIComponent(scope.tenantId)}/subscription/requests`,
        {
          method: "POST",
          data: JSON.stringify({
            productCode: "EDIR",
            requestType: "RENEWAL",
            workspaceId: subscription.workspaceId,
            planId: subscription.renewal.planId,
            billingMode: "PER_CYCLE",
            paymentMethod: payment.paymentMethod,
            paymentDate: payment.paymentDate,
            ...(payment.paymentReference.trim()
              ? { paymentReference: payment.paymentReference.trim() }
              : {}),
            ...(payment.evidenceFileId
              ? { evidenceFileId: payment.evidenceFileId }
              : {}),
            ...(payment.note.trim() ? { note: payment.note.trim() } : {}),
          }),
          suppressGlobalErrorToast: true,
        },
      );
      Toast.show({
        type: "success",
        text1: translateKey(en.subscription.renewalSubmitted),
      });
      await query.refetch();
      return true;
    } catch (error) {
      setFormError(
        getErrorMessage(
          error,
          translateKey(en.subscription.couldNotSubmitPayment),
        ),
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  const beginRenewal = (
    subscription: TenantSubscriptionOverview["subscriptions"][number],
  ) => {
    if (!subscription.renewal?.available || !subscription.renewal.planId || busy)
      return;
    openBottomSheet({
      title: (
        <Text>{translateKey(en.subscription.renewPlan)}</Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      children: (
        <RenewalRequestForm
          scope={scope}
          subscription={subscription}
          onCancel={closeBottomSheet}
          onSubmit={(payment, setFormError) =>
            submitRenewal(subscription, payment, setFormError)
          }
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 5 },
        body: { paddingHorizontal: 20 },
      },
    });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header title={translateKey(en.subscription.title)} />
      {query.isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={{ color: colors.onSurfaceVariant }}>
            {translateKey(en.subscription.loading)}
          </Text>
        </View>
      ) : query.error ? (
        <View style={styles.center}>
          <Text style={{ color: colors.onSurfaceVariant, textAlign: "center" }}>
            {getErrorMessage(query.error, translateKey(en.subscription.couldNotLoad))}
          </Text>
          <Button
            title={translateKey(en.subscription.retry)}
            onPress={() => void query.refetch()}
            loading={query.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
            />
          }
        >
          <Text style={[styles.pageTitle, { color: colors.onSurface }]}>
            {scope.product === "EQUB"
              ? translateKey(en.subscription.cycleSubscriptions)
              : translateKey(en.subscription.currentSubscription)}
          </Text>
          {scope.product === "EQUB" ? (
            <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
              Each EQUB cycle has its own plan and price.
            </Text>
          ) : null}
          {!query.data?.subscriptions.length ? (
            <View
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.outline },
              ]}
            >
              <Text style={[styles.planName, { color: colors.onSurface }]}>
                {translateKey(en.subscription.noSubscriptions)}
              </Text>
            </View>
          ) : (
            query.data.subscriptions.map((subscription) => (
              <SubscriptionCard
                key={subscription.cycleId ?? subscription.workspaceId}
                overview={query.data!}
                subscription={subscription}
                onRenew={() => beginRenewal(subscription)}
                busy={busy}
              />
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    padding: 16,
    paddingBottom: 28,
    gap: 12,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  pageTitle: {
    fontSize: scale(17),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  cardHeading: { gap: 10 },
  cardTitleWrap: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  actionButton: { flex: 1, minWidth: 140, marginBottom: 0 },
  buttonLabel: { fontSize: scale(11) },
  planHeading: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  planNameWrap: { flex: 1, gap: 2 },
  planName: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  price: { alignItems: "flex-end", gap: 2 },
  priceValue: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  details: { gap: 0 },
  infoRow: {
    minHeight: 34,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    paddingVertical: 6,
  },
  infoValue: { flex: 1, fontSize: scale(11), textAlign: "right" },
  usageSection: { gap: 10 },
  sectionTitle: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  usage: { gap: 4 },
  usageLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  meterTrack: { height: 6, borderRadius: 999, overflow: "hidden" },
  meterFill: { height: "100%", borderRadius: 999 },
  installment: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 6 },
  emptyPlan: { gap: 4 },
  notice: { borderWidth: 1, borderRadius: 10, padding: 10 },
  history: { gap: 8 },
  historyCard: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 6 },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  historyType: { flex: 1, fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  sheetForm: { gap: 12, paddingBottom: 8 },
  formActions: { flexDirection: "row", gap: 8 },
  formButton: { flex: 1, marginBottom: 0 },
});
