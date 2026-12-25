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
  Pressable,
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
  SubscriptionPlan,
  SubscriptionRequestHistory,
  SubscriptionScope,
  TenantSubscriptionOverview,
} from "./types";
import { SubCard, SubMeter, SubRow } from "./subscription-ui";
import {
  Banner,
  HeroBand,
  IconTile,
  Pill,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import {
  ChevronRight,
  CircleCheck,
  Ellipsis,
  LayoutList,
  RefreshCw,
  TrendingUp,
  type LucideIcon,
} from "lucide-react-native";
import i18n from "@/i18n";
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

type Subscription = TenantSubscriptionOverview["subscriptions"][number];

const tr = (key: string) => i18n.t(translateKey(key));

function billingLabel(plan: SubscriptionPlan) {
  return tr(
    plan.billingMode === "PER_ROUND"
      ? en.subscription.perRound
      : plan.billingInterval === "PER_CYCLE"
        ? en.subscription.perCycle
        : plan.billingInterval === "YEARLY"
          ? en.subscription.perYear
          : en.subscription.perMonth,
  );
}

function limitLabel(
  value: number | null,
  format = (n: number) => n.toLocaleString(),
) {
  return value === null ? tr(en.subscription.unlimited) : format(value);
}

/** Pill text and tone for the time left on a plan. */
function expiry(plan: SubscriptionPlan, asOf: string) {
  if (!plan.expiresAt) return null;
  const end = new Date(plan.expiresAt).getTime();
  const now = new Date(asOf).getTime();
  if (!Number.isFinite(end) || !Number.isFinite(now)) return null;
  const days = Math.ceil((end - now) / 86_400_000);
  if (days < 0) {
    return {
      label: i18n.t(translateKey(en.subscription.expiredDaysAgo), {
        count: Math.abs(days),
      }),
      tone: "danger" as Tone,
    };
  }
  if (days === 0) {
    return { label: tr(en.subscription.expiresToday), tone: "danger" as Tone };
  }
  return {
    label:
      days <= 30
        ? i18n.t(translateKey(en.subscription.expiresInDays), { count: days })
        : i18n.t(translateKey(en.subscription.daysRemaining), { count: days }),
    tone: (days <= 30 ? "warning" : "success") as Tone,
  };
}

function requestTypeLabel(request: SubscriptionRequestHistory) {
  return tr(
    request.requestType === "CAPACITY_ADDON"
      ? en.subscription.capacityIncrease
      : request.requestType === "RENEWAL"
        ? en.subscription.planRenewal
        : en.subscription.planRequest,
  );
}

function requestTone(status: SubscriptionRequestHistory["status"]): Tone {
  return status === "APPROVED"
    ? "success"
    : status === "REJECTED"
      ? "danger"
      : status === "PENDING"
        ? "warning"
        : "neutral";
}

function requestStatusLabel(status: SubscriptionRequestHistory["status"]) {
  return status === "PENDING"
    ? tr(en.subscription.submitted)
    : status === "APPROVED"
      ? tr(en.subscription.statusApproved)
      : status === "REJECTED"
        ? tr(en.subscription.statusRejected)
        : status.charAt(0) + status.slice(1).toLowerCase();
}

/** Plan name, price and expiry: on the primary band, or in a card. */
function PlanHeading({
  subscription,
  plan,
  asOf,
  onHero,
}: {
  subscription: Subscription;
  plan: SubscriptionPlan;
  asOf: string;
  onHero: boolean;
}) {
  const { colors } = useTheme();
  const left = expiry(plan, asOf);
  const main = onHero ? colors.onPrimary : colors.onSurface;
  const muted = onHero
    ? { color: colors.onPrimary, opacity: 0.82 }
    : { color: colors.onSurfaceVariant };
  return (
    <View style={styles.planHeading}>
      <View style={styles.planHeadingTop}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.eyebrow, muted]}
        >
          {[
            tr(en.subscription.currentPlan).toLocaleUpperCase(),
            subscription.cycleName ?? subscription.workspaceName,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {left ? <Pill label={left.label} tone={left.tone} /> : null}
      </View>
      <Text
        disableTranslation
        numberOfLines={2}
        style={[styles.planName, { color: main }]}
      >
        {plan.tierName ?? plan.planName}
      </Text>
      <Text disableTranslation style={[styles.planPrice, muted]}>
        {formatEtb(plan.priceEtb)} {billingLabel(plan).toLocaleLowerCase()}
      </Text>
    </View>
  );
}

function SubscriptionSection({
  overview,
  subscription,
  onHero,
  inlineActions,
  onRenew,
  busy,
}: {
  overview: TenantSubscriptionOverview;
  subscription: Subscription;
  /** The plan heading is drawn on the primary band above. */
  onHero: boolean;
  /** Actions in the card list; otherwise the screen pins them to the bottom. */
  inlineActions: boolean;
  onRenew: () => void;
  busy: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const successFg = toneColors(theme, "success").fg;
  const plan = subscription.plan;
  const isEdir = overview.product === "EDIR";
  const pendingRequest = subscription.requestHistory.some(
    (request) => request.status === "PENDING",
  );
  const [latest, ...earlier] = subscription.requestHistory;
  return (
    <View style={styles.section}>
      {plan && !onHero ? (
        <SubCard>
          <PlanHeading
            subscription={subscription}
            plan={plan}
            asOf={overview.asOf}
            onHero={false}
          />
        </SubCard>
      ) : null}

      {plan ? (
        <>
          <SubCard>
            <SubRow
              first
              label={translateKey(en.subscription.assignedOn)}
              value={formatSubscriptionDate(plan.startedAt)}
            />
            <SubRow
              label={translateKey(en.subscription.subscriptionPeriod)}
              value={
                plan.expiresAt
                  ? `${formatSubscriptionDate(plan.startedAt)} – ${formatSubscriptionDate(plan.expiresAt)}`
                  : tr(en.subscription.cycleEndDateNotSet)
              }
            />
            {isEdir ? (
              <SubRow
                label={translateKey(en.subscription.maximumEdirAge)}
                value={
                  plan.maxTenureYears === null
                    ? tr(en.subscription.unlimited)
                    : `${plan.maxTenureYears} years`
                }
              />
            ) : (
              <>
                <SubRow
                  label={translateKey(en.subscription.cycleFrequency)}
                  value={
                    plan.cycleFrequency === "DAILY_WEEKLY"
                      ? "Daily / weekly"
                      : plan.cycleFrequency === "MONTHLY_BIWEEKLY"
                        ? "Monthly / bi-weekly"
                        : (plan.cycleFrequency ?? "-")
                  }
                />
                <SubRow
                  label={translateKey(en.subscription.maximumCyclePool)}
                  value={limitLabel(plan.maxPoolEtb, (n) => formatEtb(n))}
                />
              </>
            )}
          </SubCard>

          <SubCard title={translateKey(en.subscription.planUsage)}>
            {isEdir ? (
              <>
                <SubMeter
                  label={translateKey(en.subscription.activeMembers)}
                  used={plan.usage?.activeMembers ?? 0}
                  limit={plan.memberLimit}
                  unlimitedLabel={translateKey(en.subscription.unlimited)}
                />
                <SubMeter
                  label={translateKey(
                    plan.billingInterval === "YEARLY"
                      ? en.subscription.smsThisYear
                      : en.subscription.smsThisMonth,
                  )}
                  used={plan.usage?.smsUsedThisPeriod ?? 0}
                  limit={plan.includedSms}
                  unlimitedLabel={translateKey(en.subscription.unlimited)}
                />
              </>
            ) : (
              <>
                <SubMeter
                  label={translateKey(en.subscription.activeParticipants)}
                  used={plan.usage?.activeParticipants ?? 0}
                  limit={plan.participantLimit}
                  unlimitedLabel={translateKey(en.subscription.unlimited)}
                />
                {plan.includedSms !== null ? (
                  <SubMeter
                    label={translateKey(en.subscription.smsThisCycle)}
                    used={plan.usage?.smsUsedThisCycle ?? 0}
                    limit={plan.includedSms}
                    unlimitedLabel={translateKey(en.subscription.unlimited)}
                  />
                ) : null}
              </>
            )}
          </SubCard>

          {!isEdir && plan.billingMode === "PER_ROUND" ? (
            <SubCard title={translateKey(en.subscription.roundPayments)}>
              {plan.installments.length ? (
                plan.installments.map((installment, index) => (
                  <View
                    key={installment.installmentId}
                    style={[
                      styles.installment,
                      index > 0 && {
                        borderTopWidth: 1,
                        borderStyle: "dashed",
                        borderTopColor: colors.outlineVariant,
                      },
                    ]}
                  >
                    <View style={styles.installmentCopy}>
                      <Text
                        disableTranslation
                        style={[
                          styles.installmentTitle,
                          { color: colors.onSurface },
                        ]}
                      >
                        {`Payment ${installment.installmentNo} · ${formatEtb(installment.amountEtb)}`}
                      </Text>
                      <Text
                        disableTranslation
                        style={[
                          styles.smallText,
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {installment.dueAt
                          ? formatSubscriptionDate(installment.dueAt)
                          : installment.dueAfterRound > 0
                            ? `After draw ${installment.dueAfterRound}`
                            : tr(en.subscription.dueAtCycleRequest)}
                      </Text>
                    </View>
                    <StatusIndicator status={installment.status} />
                  </View>
                ))
              ) : (
                <Text
                  disableTranslation
                  style={[styles.smallText, { color: colors.onSurfaceVariant }]}
                >
                  {tr(en.subscription.installmentsWillShowWhenActivated)}
                </Text>
              )}
            </SubCard>
          ) : null}
        </>
      ) : (
        <SubCard>
          <Text
            disableTranslation
            style={[styles.emptyTitle, { color: colors.onSurface }]}
          >
            {tr(en.subscription.noActiveSubscriptionPlan)}
          </Text>
          <Text
            disableTranslation
            style={[styles.smallText, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.subscription.contactAdministrator)}
          </Text>
        </SubCard>
      )}

      {latest ? (
        <SubCard
          title={translateKey(en.subscription.requestStatus)}
          right={
            <Pill
              label={requestStatusLabel(latest.status)}
              tone={requestTone(latest.status)}
            />
          }
        >
          <SubRow
            first
            label={translateKey(en.subscription.request)}
            value={requestTypeLabel(latest)}
          />
          {latest.requestType === "CAPACITY_ADDON" ? (
            <SubRow
              label={translateKey(en.subscription.capacityIncrease)}
              value={[
                latest.memberCapacityAdded > 0
                  ? `+${latest.memberCapacityAdded} ${tr(en.subscription.additionalMembers).toLocaleLowerCase()}`
                  : null,
                latest.participantCapacityAdded > 0
                  ? `+${latest.participantCapacityAdded} ${tr(en.subscription.additionalParticipants).toLocaleLowerCase()}`
                  : null,
                latest.smsCapacityAdded > 0
                  ? `+${latest.smsCapacityAdded} SMS`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            />
          ) : null}
          <SubRow
            label={translateKey(en.subscription.paymentAmount)}
            value={formatEtb(latest.amountEtb)}
          />
          <SubRow
            label={translateKey(en.subscription.submitted)}
            value={formatSubscriptionDate(latest.submittedAt)}
          />
          {latest.reviewedAt ? (
            <SubRow
              label={translateKey(en.subscription.reviewed)}
              value={formatSubscriptionDate(latest.reviewedAt)}
            />
          ) : null}
          {latest.reviewNote ? (
            <SubRow
              label={translateKey(en.subscription.reviewNote)}
              value={latest.reviewNote}
            />
          ) : null}
          {pendingRequest ? (
            <View style={styles.bannerWrap}>
              <Banner
                tone="warning"
                message={tr(en.subscription.pendingRequest)}
              />
            </View>
          ) : null}
          {earlier.length ? (
            <View
              style={[
                styles.earlier,
                { borderTopColor: colors.outlineVariant },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.earlierTitle,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {tr(en.subscription.earlierRequests).toLocaleUpperCase()}
              </Text>
              {earlier.map((request) => (
                <View key={request.requestId} style={styles.earlierRow}>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[styles.earlierText, { color: colors.onSurface }]}
                  >
                    {`${requestTypeLabel(request)} · ${formatEtb(request.amountEtb)}`}
                  </Text>
                  <Text
                    disableTranslation
                    style={[
                      styles.smallText,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {formatSubscriptionDate(request.submittedAt)}
                  </Text>
                  <Pill
                    label={requestStatusLabel(request.status)}
                    tone={requestTone(request.status)}
                  />
                </View>
              ))}
            </View>
          ) : null}
        </SubCard>
      ) : null}

      {plan?.includedFeatures.length ? (
        <SubCard title={translateKey(en.subscription.planFeatures)}>
          {plan.includedFeatures.map((feature) => (
            <View key={feature.key} style={styles.feature}>
              <CircleCheck size={17} color={successFg} />
              <Text
                disableTranslation
                style={[styles.featureText, { color: colors.onSurface }]}
              >
                {feature.label}
              </Text>
            </View>
          ))}
        </SubCard>
      ) : null}

      {inlineActions ? (
        <SectionActions
          overview={overview}
          subscription={subscription}
          busy={busy}
          onRenew={onRenew}
        />
      ) : null}
    </View>
  );
}

/** Capacity increase, Available plans and (EDIR) Renew plan. */
type ActionItem = {
  key: string;
  icon: LucideIcon;
  tone: Tone;
  title: string;
  hint: string;
  disabled: boolean;
  onPress: () => void;
};

function ActionsSheet({ items }: { items: ActionItem[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sheetList}>
      {items.map((item, index) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          accessibilityState={{ disabled: item.disabled }}
          disabled={item.disabled}
          onPress={item.onPress}
          android_ripple={{ color: colors.outlineVariant }}
          style={[
            styles.sheetRow,
            index > 0 && {
              borderTopWidth: 1,
              borderTopColor: colors.outlineVariant,
            },
            item.disabled && { opacity: 0.5 },
          ]}
        >
          <IconTile icon={item.icon} tone={item.tone} size={38} />
          <View style={styles.sheetCopy}>
            <Text
              disableTranslation
              style={[styles.sheetTitle, { color: colors.onSurface }]}
            >
              {item.title}
            </Text>
            <Text
              disableTranslation
              style={[styles.smallText, { color: colors.onSurfaceVariant }]}
            >
              {item.hint}
            </Text>
          </View>
          <ChevronRight size={18} color={colors.onSurfaceVariant} />
        </Pressable>
      ))}
    </View>
  );
}

/** One "More actions" button; the actions open in a bottom sheet. */
function SectionActions({
  overview,
  subscription,
  busy,
  onRenew,
}: {
  overview: TenantSubscriptionOverview;
  subscription: Subscription;
  busy: boolean;
  onRenew: () => void;
}) {
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const isEdir = overview.product === "EDIR";
  const plan = subscription.plan;
  const pendingRequest = subscription.requestHistory.some(
    (request) => request.status === "PENDING",
  );
  const plansDisabled = busy || (!isEdir && !subscription.cycleId);
  const goToPlans = (capacity: boolean) => {
    closeBottomSheet();
    router.push({
      pathname: "/subscription/available-plans",
      params: {
        workspaceId: subscription.workspaceId,
        ...(subscription.cycleId ? { cycleId: subscription.cycleId } : {}),
        ...(capacity ? { action: "capacity" } : {}),
      },
    });
  };
  const pendingHint = tr(en.subscription.renewalDisabledPending);

  const openActions = () => {
    const items: ActionItem[] = [
      ...(isEdir && plan
        ? [
            {
              key: "renew",
              icon: RefreshCw,
              tone: "primary" as Tone,
              title: tr(en.subscription.renewPlan),
              hint: pendingRequest
                ? pendingHint
                : !subscription.renewal?.available ||
                    !subscription.renewal.planId
                  ? subscription.renewal?.reason ||
                    tr(en.subscription.renewalUnavailable)
                  : tr(en.subscription.renewActionHint),
              disabled: renewDisabled(subscription, busy),
              onPress: () => {
                closeBottomSheet();
                // Only one sheet is shown at a time: let this one close first.
                setTimeout(onRenew, 300);
              },
            },
          ]
        : []),
      ...(plan
        ? [
            {
              key: "capacity",
              icon: TrendingUp,
              tone: "success" as Tone,
              title: tr(en.subscription.capacityIncrease),
              hint: pendingRequest
                ? pendingHint
                : tr(en.subscription.capacityActionHint),
              disabled: plansDisabled || pendingRequest,
              onPress: () => goToPlans(true),
            },
          ]
        : []),
      {
        key: "plans",
        icon: LayoutList,
        tone: "neutral",
        title: tr(en.subscription.availablePlans),
        hint: tr(en.subscription.plansActionHint),
        disabled: plansDisabled,
        onPress: () => goToPlans(false),
      },
    ];
    openBottomSheet({
      title: (
        <Text disableTranslation style={styles.sheetHeading}>
          {tr(en.subscription.moreActions)}
        </Text>
      ),
      snapPoints: "auto",
      children: <ActionsSheet items={items} />,
      containerStyle: {
        header: { paddingHorizontal: 12 },
        body: { paddingHorizontal: 12 },
      },
    });
  };

  return (
    <Button
      title={translateKey(en.subscription.moreActions)}
      onPress={openActions}
      mode={buttonMode.CONTAINED}
      disabled={busy}
      icon={({ color }: { color: string }) => (
        <Ellipsis size={18} color={color} />
      )}
      style={{ marginBottom: 0 }}
      contentStyle={styles.footerButton}
      labelStyle={styles.buttonLabel}
    />
  );
}

function renewDisabled(subscription: Subscription, busy: boolean) {
  return (
    !subscription.renewal?.available ||
    !subscription.renewal.planId ||
    subscription.requestHistory.some(
      (request) => request.status === "PENDING",
    ) ||
    busy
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
    if (
      !subscription.renewal?.available ||
      !subscription.renewal.planId ||
      busy
    )
      return;
    openBottomSheet({
      title: <Text>{translateKey(en.subscription.renewPlan)}</Text>,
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

  const subscriptions = query.data?.subscriptions ?? [];
  const single = subscriptions.length === 1 ? subscriptions[0] : undefined;
  const heroPlan = single?.plan ?? null;
  const pinned = single;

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
            {getErrorMessage(
              query.error,
              translateKey(en.subscription.couldNotLoad),
            )}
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
        <>
          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={query.isRefetching}
                onRefresh={() => void query.refetch()}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
          >
            {single && heroPlan ? (
              <HeroBand style={styles.hero}>
                <PlanHeading
                  subscription={single}
                  plan={heroPlan}
                  asOf={query.data!.asOf}
                  onHero
                />
              </HeroBand>
            ) : null}
            <View
              style={[
                styles.content,
                single && heroPlan ? styles.overlap : undefined,
              ]}
            >
              {scope.product === "EQUB" && subscriptions.length > 1 ? (
                <Text
                  disableTranslation
                  style={[styles.smallText, { color: colors.onSurfaceVariant }]}
                >
                  Each EQUB cycle has its own plan and price.
                </Text>
              ) : null}
              {!subscriptions.length ? (
                <SubCard>
                  <Text
                    disableTranslation
                    style={[styles.emptyTitle, { color: colors.onSurface }]}
                  >
                    {tr(en.subscription.noSubscriptions)}
                  </Text>
                </SubCard>
              ) : (
                subscriptions.map((subscription) => (
                  <SubscriptionSection
                    key={subscription.cycleId ?? subscription.workspaceId}
                    overview={query.data!}
                    subscription={subscription}
                    onHero={subscription === single && Boolean(heroPlan)}
                    inlineActions={subscription !== pinned}
                    onRenew={() => beginRenewal(subscription)}
                    busy={busy}
                  />
                ))
              )}
            </View>
          </ScrollView>
          {pinned ? (
            <View
              style={[
                styles.footer,
                {
                  backgroundColor: colors.surface,
                  borderTopColor: colors.outlineVariant,
                },
              ]}
            >
              <SectionActions
                overview={query.data!}
                subscription={pinned}
                busy={busy}
                onRenew={() => beginRenewal(pinned)}
              />
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flexGrow: 1, paddingBottom: 20 },
  hero: { paddingTop: 4 },
  overlap: { marginTop: -46 },
  content: { paddingHorizontal: 12, paddingTop: 12, gap: 10 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  section: { gap: 10 },
  planHeading: { gap: 2 },
  planHeadingTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  eyebrow: {
    flexShrink: 1,
    fontSize: scale(10),
    letterSpacing: 0.6,
    fontFamily: "PlusJakartaSansBold",
  },
  planName: { fontSize: scale(22), fontFamily: "PlusJakartaSansBold" },
  planPrice: { fontSize: scale(12) },
  installment: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 8,
  },
  installmentCopy: { flex: 1, minWidth: 0, gap: 1 },
  installmentTitle: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  smallText: { fontSize: scale(10.5) },
  emptyTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  bannerWrap: { marginTop: 4, marginBottom: 2 },
  earlier: { borderTopWidth: 1, marginTop: 4, paddingTop: 8, gap: 6 },
  earlierTitle: {
    fontSize: scale(9.5),
    letterSpacing: 0.6,
    fontFamily: "PlusJakartaSansBold",
  },
  earlierRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  earlierText: { flex: 1, minWidth: 0, fontSize: scale(11) },
  feature: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 3,
  },
  featureText: { flex: 1, fontSize: scale(11.5) },
  sheetList: { paddingBottom: 12 },
  sheetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  sheetCopy: { flex: 1, minWidth: 0, gap: 1 },
  sheetTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  sheetHeading: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  buttonLabel: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
  },
  footerButton: { height: 44 },
  sheetForm: { gap: 12, paddingBottom: 8 },
  priceValue: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  formActions: { flexDirection: "row", gap: 8 },
  formButton: { flex: 1, marginBottom: 0 },
});
