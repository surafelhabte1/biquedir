import { Index as Header } from "@/src/components/common/header";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { StaticSelect } from "@/src/components/common/static-select";
import { StatusIndicator } from "@/src/components/common/status";
import { Text } from "@/src/components/ui/text";
import Button, { buttonMode } from "@/src/components/ui/button";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { apiRequest } from "@/src/services/api";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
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
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { PaymentDetailsFields } from "./payment-details-fields";
import type {
  AvailableSubscriptionPlans,
  BillingMode,
  PaymentDetails,
  SubscriptionPlanOption,
  SubscriptionRequestHistory,
  SubscriptionScope,
} from "./types";
import {
  formatEtb,
  formatSubscriptionDate,
  todayInEthiopia,
  validPaymentDate,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type CapacityValues = {
  members: string;
  participants: string;
  sms: string;
};

const initialPaymentDetails = (): PaymentDetails => ({
  paymentMethod: "CASH",
  paymentDate: todayInEthiopia(),
  paymentReference: "",
  evidenceFileId: "",
  note: "",
});

function isValidUnits(value: string, maximum: number) {
  if (!/^\d+$/.test(value)) return false;
  const units = Number(value);
  return Number.isSafeInteger(units) && units >= 0 && units <= maximum;
}

function PlanCard({
  product,
  plan,
  selected,
  disabled,
  onSelect,
}: {
  product: SubscriptionScope["product"];
  plan: SubscriptionPlanOption;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const { colors } = useTheme();
  const eligible = plan.eligible && !disabled;
  return (
    <View
      style={[
        styles.planCard,
        {
          backgroundColor: colors.surface,
          borderColor: selected ? colors.primary : colors.outline,
          opacity: plan.eligible ? 1 : 0.72,
        },
      ]}
    >
      <View style={styles.planHeading}>
        <View style={styles.planNameWrap}>
          <Text style={[styles.planName, { color: colors.onSurface }]}>
            {plan.tierName ?? plan.name}
          </Text>
          {plan.tierName && plan.tierName !== plan.name ? (
            <Text
              style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}
            >
              {plan.name}
            </Text>
          ) : null}
        </View>
        <View style={styles.price}>
          <Text style={[styles.planName, { color: colors.onSurface }]}>
            {formatEtb(plan.priceEtb)}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
            {product === "EDIR"
              ? plan.billingInterval === "YEARLY"
                ? translateKey(en.subscription.perYear)
                : translateKey(en.subscription.perMonth)
              : translateKey(en.subscription.perCycle)}
          </Text>
        </View>
      </View>
      {plan.description ? (
        <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
          {plan.description}
        </Text>
      ) : null}
      <View style={styles.planDetails}>
        {product === "EDIR" ? (
          <>
            <PlanDetail
              label={translateKey(en.subscription.maximumActiveMembers)}
              value={
                plan.memberLimit === null
                  ? translateKey(en.subscription.unlimited)
                  : plan.memberLimit.toLocaleString()
              }
            />
            {plan.maxTenureYears !== null ? (
              <PlanDetail
                label={translateKey(en.subscription.maximumEdirAge)}
                value={`${plan.maxTenureYears} years`}
              />
            ) : null}
            <PlanDetail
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
            <PlanDetail
              label={translateKey(en.subscription.maximumParticipants)}
              value={
                plan.participantLimit === null
                  ? translateKey(en.subscription.unlimited)
                  : plan.participantLimit.toLocaleString()
              }
            />
            <PlanDetail
              label={translateKey(en.subscription.maximumCyclePool)}
              value={
                plan.maxPoolEtb === null
                  ? translateKey(en.subscription.unlimited)
                  : formatEtb(plan.maxPoolEtb)
              }
            />
            <PlanDetail
              label={translateKey(en.subscription.cycleFrequency)}
              value={
                plan.cycleFrequency === "DAILY_WEEKLY"
                  ? "Daily / weekly"
                  : plan.cycleFrequency === "MONTHLY_BIWEEKLY"
                    ? "Monthly / bi-weekly"
                    : (plan.cycleFrequency ?? "-")
              }
            />
            <PlanDetail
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
      {plan.features.length ? (
        <View style={styles.features}>
          <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
            {translateKey(en.subscription.includedFeatures)}
          </Text>
          {plan.features.map((feature) => (
            <Text
              key={feature.key}
              style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}
            >
              • {feature.label}
            </Text>
          ))}
        </View>
      ) : null}
      {!plan.eligible && plan.reason ? (
        <Text style={{ color: colors.error, fontSize: scale(10) }}>
          {plan.reason}
        </Text>
      ) : null}
      <Button
        title={
          plan.isCurrent
            ? translateKey(en.subscription.currentPlan)
            : translateKey(en.subscription.applyForPlan)
        }
        onPress={onSelect}
        disabled={!eligible}
        style={styles.planButton}
      />
    </View>
  );
}

function PlanDetail({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.detailRow, { borderTopColor: colors.outlineVariant }]}>
      <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
        {label}
      </Text>
      <Text style={{ color: colors.onSurface, fontSize: scale(10) }}>
        {value}
      </Text>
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
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>
        {translateKey(en.subscription.requestStatus)}
      </Text>
      {requests.map((request) => (
        <View
          key={request.requestId}
          style={[
            styles.historyCard,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <View style={styles.historyHeader}>
            <StatusIndicator status={request.status} />
            <Text style={{ color: colors.onSurface, fontSize: scale(11) }}>
              {formatEtb(request.amountEtb)}
            </Text>
          </View>
          <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
            {translateKey(en.subscription.submitted)}:{" "}
            {formatSubscriptionDate(request.submittedAt)}
            {request.reviewNote ? ` · ${request.reviewNote}` : ""}
          </Text>
        </View>
      ))}
    </View>
  );
}

function PlanRequestForm({
  scope,
  plan,
  currentCount,
  onCancel,
  onSubmit,
}: {
  scope: SubscriptionScope;
  plan: SubscriptionPlanOption;
  currentCount: number;
  onCancel: () => void;
  onSubmit: (
    billingMode: BillingMode,
    payment: PaymentDetails,
    setError: (message: string) => void,
  ) => Promise<boolean>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [billingMode, setBillingMode] = useState<BillingMode>("PER_CYCLE");
  const [payment, setPayment] = useState(initialPaymentDetails);
  const [paymentUploading, setPaymentUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const amount =
    scope.product === "EQUB" && billingMode === "PER_ROUND"
      ? formatEtb(Math.round(Number(plan.priceEtb) / Math.max(1, currentCount)))
      : formatEtb(plan.priceEtb);

  const submit = async () => {
    if (submitting || paymentUploading) return;
    setSubmitting(true);
    let succeeded = false;
    try {
      succeeded = await onSubmit(billingMode, payment, setError);
    } finally {
      setSubmitting(false);
    }
    if (succeeded) closeBottomSheet();
  };

  return (
    <View style={styles.sheetForm}>
      <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
        {translateKey(en.subscription.submitPaymentForReview)}
      </Text>
      {scope.product === "EQUB" ? (
        <StaticSelect
          label={translateKey(en.subscription.paymentOption)}
          placeholder={translateKey(en.subscription.paymentOption)}
          options={[
            {
              value: "PER_CYCLE",
              label: translateKey(en.subscription.onePaymentPerCycle),
            },
            ...(currentCount > 0
              ? [
                  {
                    value: "PER_ROUND",
                    label: translateKey(en.subscription.equalPaymentsPerRound),
                  },
                ]
              : []),
          ]}
          value={billingMode}
          disabled={submitting || paymentUploading}
          onChangeText={(value) => setBillingMode(value as BillingMode)}
        />
      ) : null}
      <View style={styles.amount}>
        <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
          {billingMode === "PER_ROUND" && scope.product === "EQUB"
            ? translateKey(en.subscription.firstPaymentDueNow)
            : translateKey(en.subscription.paymentAmount)}
        </Text>
        <Text style={[styles.priceValue, { color: colors.onSurface }]}>
          {amount}
        </Text>
      </View>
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
          title={translateKey(en.subscription.submitPayment)}
          onPress={() => void submit()}
          loading={submitting}
          disabled={submitting || paymentUploading}
          style={styles.formButton}
        />
      </View>
    </View>
  );
}

function CapacityAddonForm({
  scope,
  currentSubscription,
  addonPricing,
  onCancel,
  onSubmit,
}: {
  scope: SubscriptionScope;
  currentSubscription: NonNullable<
    AvailableSubscriptionPlans["currentSubscription"]
  >;
  addonPricing: AvailableSubscriptionPlans["addonPricing"];
  onCancel: () => void;
  onSubmit: (
    units: CapacityValues,
    payment: PaymentDetails,
    setError: (message: string) => void,
  ) => Promise<boolean>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [payment, setPayment] = useState(initialPaymentDetails);
  const [units, setUnits] = useState<CapacityValues>({
    members: "0",
    participants: "0",
    sms: "0",
  });
  const [paymentUploading, setPaymentUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const unitsOrZero = (value: string) =>
    /^\d+$/.test(value) ? Number(value) : 0;
  const capacityAmount = formatEtb(
    unitsOrZero(units.members) * Number(addonPricing.memberEtb ?? 0) +
      unitsOrZero(units.participants) *
        Number(addonPricing.participantEtb ?? 0) +
      unitsOrZero(units.sms) * Number(addonPricing.smsEtb ?? 0),
  );

  const submit = async () => {
    if (submitting || paymentUploading) return;
    setSubmitting(true);
    let succeeded = false;
    try {
      succeeded = await onSubmit(units, payment, setError);
    } finally {
      setSubmitting(false);
    }
    if (succeeded) closeBottomSheet();
  };

  return (
    <View style={styles.sheetForm}>
      <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
        {translateKey(en.subscription.chooseExtraCapacity)}
      </Text>
      {scope.product === "EDIR" &&
      currentSubscription.memberCapacity !== null &&
      Number(addonPricing.memberEtb) > 0 ? (
        <View style={styles.capacityField}>
          <TextInput
            label={translateKey(en.subscription.additionalMembers)}
            value={units.members}
            onChangeText={(members) =>
              setUnits((value) => ({ ...value, members }))
            }
            keyboardType="number-pad"
            mode={textInputMode.OUTLINE}
            disabled={submitting || paymentUploading}
            bottomSheetInput
          />
          <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
            {formatEtb(addonPricing.memberEtb ?? "0")}{" "}
            {translateKey(en.subscription.perMemberBillingPeriod)}
          </Text>
        </View>
      ) : null}
      {scope.product === "EQUB" &&
      currentSubscription.participantCapacity !== null &&
      Number(addonPricing.participantEtb) > 0 ? (
        <View style={styles.capacityField}>
          <TextInput
            label={translateKey(en.subscription.additionalParticipants)}
            value={units.participants}
            onChangeText={(participants) =>
              setUnits((value) => ({ ...value, participants }))
            }
            keyboardType="number-pad"
            mode={textInputMode.OUTLINE}
            disabled={submitting || paymentUploading}
            bottomSheetInput
          />
          <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
            {formatEtb(addonPricing.participantEtb ?? "0")}{" "}
            {translateKey(en.subscription.perParticipantCycle)}
          </Text>
        </View>
      ) : null}
      {currentSubscription.smsCapacity !== null &&
      Number(addonPricing.smsEtb) > 0 ? (
        <View style={styles.capacityField}>
          <TextInput
            label={translateKey(en.subscription.additionalSms)}
            value={units.sms}
            onChangeText={(sms) => setUnits((value) => ({ ...value, sms }))}
            keyboardType="number-pad"
            mode={textInputMode.OUTLINE}
            disabled={submitting || paymentUploading}
            bottomSheetInput
          />
          <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
            {formatEtb(addonPricing.smsEtb ?? "0")}{" "}
            {scope.product === "EDIR"
              ? currentSubscription.billingInterval === "YEARLY"
                ? translateKey(en.subscription.perSmsYear)
                : translateKey(en.subscription.perSmsMonth)
              : translateKey(en.subscription.perSmsCycle)}
          </Text>
        </View>
      ) : null}
      <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(10) }}>
        {scope.product === "EDIR"
          ? translateKey(en.subscription.edirCapacityPeriodHelp)
          : translateKey(en.subscription.equbCapacityPeriodHelp)}
      </Text>
      <View style={styles.amount}>
        <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
          {translateKey(en.subscription.paymentAmount)}
        </Text>
        <Text style={[styles.priceValue, { color: colors.onSurface }]}>
          {capacityAmount}
        </Text>
      </View>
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
          title={translateKey(en.subscription.submitCapacityPayment)}
          onPress={() => void submit()}
          loading={submitting}
          disabled={submitting || paymentUploading}
          style={styles.formButton}
          labelStyle={styles.smallButtonLabel}
        />
      </View>
    </View>
  );
}

export function AvailablePlansScreen({
  scope,
  cycleId,
}: {
  scope: SubscriptionScope;
  cycleId?: string;
}) {
  const { colors } = useTheme();
  const [selected, setSelected] = useState<SubscriptionPlanOption | null>(null);
  const [busy, setBusy] = useState(false);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );

  const query = useQuery({
    queryKey: [
      "available-subscription-plans",
      scope.tenantId,
      scope.product,
      scope.workspaceId,
      cycleId,
    ],
    queryFn: () => {
      const params = new URLSearchParams({
        product: scope.product,
        workspaceId: scope.workspaceId,
      });
      if (cycleId) params.set("cycleId", cycleId);
      return apiRequest<AvailableSubscriptionPlans>(
        `/api/platform/tenants/${encodeURIComponent(scope.tenantId)}/subscription/available-plans?${params.toString()}`,
        { suppressGlobalErrorToast: true },
      );
    },
    enabled: Boolean(scope.product !== "EQUB" || cycleId),
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
  });

  const data = query.data;
  const capacityOptionsAvailable = Boolean(
    data?.currentSubscription &&
    ((scope.product === "EDIR" &&
      data.currentSubscription.memberCapacity !== null &&
      Number(data.addonPricing.memberEtb) > 0) ||
      (scope.product === "EQUB" &&
        data.currentSubscription.participantCapacity !== null &&
        Number(data.addonPricing.participantEtb) > 0) ||
      (data.currentSubscription.smsCapacity !== null &&
        Number(data.addonPricing.smsEtb) > 0)),
  );

  const submitRequest = async (
    requestType: "PLAN_CHANGE" | "CAPACITY_ADDON",
    planId: string,
    requestedBillingMode: BillingMode,
    requestPayment: PaymentDetails,
    onRequestError: (message: string) => void,
    capacities = {
      memberCapacityAdded: 0,
      participantCapacityAdded: 0,
      smsCapacityAdded: 0,
    },
  ): Promise<boolean> => {
    if (!data || busy) return false;
    if (!validPaymentDate(requestPayment.paymentDate)) {
      onRequestError(translateKey(en.subscription.validPaymentDate));
      return false;
    }
    if (
      requestPayment.paymentReference.trim().length > 200 ||
      requestPayment.note.trim().length > 500
    ) {
      onRequestError(translateKey(en.subscription.paymentFieldsTooLong));
      return false;
    }
    setBusy(true);
    onRequestError("");
    try {
      await apiRequest(
        `/api/platform/tenants/${encodeURIComponent(scope.tenantId)}/subscription/requests`,
        {
          method: "POST",
          data: JSON.stringify({
            productCode: scope.product,
            requestType,
            workspaceId: scope.workspaceId,
            ...(cycleId ? { cycleId } : {}),
            planId,
            billingMode: requestedBillingMode,
            ...capacities,
            paymentMethod: requestPayment.paymentMethod,
            paymentDate: requestPayment.paymentDate,
            ...(requestPayment.paymentReference.trim()
              ? { paymentReference: requestPayment.paymentReference.trim() }
              : {}),
            ...(requestPayment.evidenceFileId
              ? { evidenceFileId: requestPayment.evidenceFileId }
              : {}),
            ...(requestPayment.note.trim()
              ? { note: requestPayment.note.trim() }
              : {}),
          }),
          suppressGlobalErrorToast: true,
        },
      );
      Toast.show({
        type: "success",
        text1: translateKey(
          requestType === "CAPACITY_ADDON"
            ? en.subscription.capacitySubmitted
            : en.subscription.paymentSubmitted,
        ),
      });
      await query.refetch();
      return true;
    } catch (cause) {
      onRequestError(
        getErrorMessage(
          cause,
          translateKey(
            requestType === "CAPACITY_ADDON"
              ? en.subscription.couldNotSubmitCapacity
              : en.subscription.couldNotSubmitPayment,
          ),
        ),
      );
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submitCapacityRequest = async (
    capacityUnits: CapacityValues,
    requestPayment: PaymentDetails,
    setFormError: (message: string) => void,
  ): Promise<boolean> => {
    const memberCapacityAdded =
      scope.product === "EDIR" ? Number(capacityUnits.members) : 0;
    const participantCapacityAdded =
      scope.product === "EQUB" ? Number(capacityUnits.participants) : 0;
    const smsCapacityAdded = Number(capacityUnits.sms);
    if (
      !isValidUnits(String(memberCapacityAdded), 100000) ||
      !isValidUnits(String(participantCapacityAdded), 100000) ||
      !isValidUnits(String(smsCapacityAdded), 1000000)
    ) {
      setFormError(translateKey(en.subscription.validCapacityAmounts));
      return false;
    }
    if (memberCapacityAdded + participantCapacityAdded + smsCapacityAdded < 1) {
      setFormError(translateKey(en.subscription.enterCapacity));
      return false;
    }
    if (!data?.currentSubscription) return false;
    return submitRequest(
      "CAPACITY_ADDON",
      data.currentSubscription.planId,
      data.currentSubscription.billingMode,
      requestPayment,
      setFormError,
      {
        memberCapacityAdded,
        participantCapacityAdded,
        smsCapacityAdded,
      },
    );
  };

  const cancelSubscriptionRequest = async (requestId: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await apiRequest(
        `/api/platform/tenants/${encodeURIComponent(scope.tenantId)}/subscription/requests/${encodeURIComponent(requestId)}/cancel`,
        {
          method: "POST",
          data: JSON.stringify({}),
          suppressGlobalErrorToast: true,
        },
      );
      Toast.show({
        type: "success",
        text1: translateKey(en.subscription.requestCancelled),
      });
      await query.refetch();
    } catch (cause) {
      console.log("cancelSubscriptionRequest error", cause);
      Toast.show({
        type: "error",
        text1: getErrorMessage(
          cause,
          translateKey(en.subscription.couldNotCancelRequest),
        ),
      });
    } finally {
      setBusy(false);
    }
  };

  const confirmCancelRequest = (requestId: string) => {
    openConfirmationModal({
      title: i18n.t(translateKey(en.subscription.cancelRequestTitle)),
      content: i18n.t(translateKey(en.subscription.cancelRequestConfirmation)),
      okButtonText: translateKey(en.subscription.confirmCancelRequest),
      cancelButtonText: translateKey(en.subscription.keepRequest),
      onOk: () => {
        void cancelSubscriptionRequest(requestId);
      },
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  const pendingRequest = data?.pendingRequest;

  const beginPlanRequest = (plan: SubscriptionPlanOption) => {
    setSelected(plan);
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {i18n.t(translateKey(en.subscription.applyForPlanNamed), {
            plan: plan.tierName ?? plan.name,
          })}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      onClose: () => {
        setSelected(null);
      },
      children: (
        <PlanRequestForm
          scope={scope}
          plan={plan}
          currentCount={data?.currentCount ?? 0}
          onCancel={closeBottomSheet}
          onSubmit={(requestedBillingMode, requestPayment, setFormError) =>
            submitRequest(
              "PLAN_CHANGE",
              plan.planId,
              scope.product === "EQUB" ? requestedBillingMode : "PER_CYCLE",
              requestPayment,
              setFormError,
            )
          }
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 5 },
        body: { paddingHorizontal: 20 },
      },
    });
  };

  const beginCapacityRequest = () => {
    const currentData = data;
    const currentSubscription = currentData?.currentSubscription;
    if (!currentSubscription) return;
    setSelected(null);
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {i18n.t(translateKey(en.subscription.addCapacity))}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      children: (
        <CapacityAddonForm
          scope={scope}
          currentSubscription={currentSubscription}
          addonPricing={currentData.addonPricing}
          onCancel={closeBottomSheet}
          onSubmit={submitCapacityRequest}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 5 },
        body: { paddingHorizontal: 20 },
      },
    });
  };

  const confirmPlanRequest = (plan: SubscriptionPlanOption) => {
    openConfirmationModal({
      title: i18n.t(translateKey(en.subscription.confirmPlanRequest)),
      content: i18n.t(translateKey(en.subscription.confirmPlanApplication), {
        plan: plan.tierName ?? plan.name,
      }),
      okButtonText: translateKey(en.subscription.continueToPayment),
      cancelButtonText: translateKey(en.common.cancel),
      onOk: () => beginPlanRequest(plan),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={translateKey(en.subscription.availablePlans)}
        onBackPress={() => router.replace("/subscription")}
      />
      {scope.product === "EQUB" && !cycleId ? (
        <View style={styles.center}>
          <Text style={{ color: colors.onSurfaceVariant, textAlign: "center" }}>
            {translateKey(en.subscription.contextUnavailable)}
          </Text>
          <Button
            title={translateKey(en.subscription.goToWorkspace)}
            onPress={() => router.replace("/subscription")}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        </View>
      ) : query.isLoading ? (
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
              translateKey(en.subscription.couldNotLoadPlans),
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
      ) : data ? (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void query.refetch()}
            />
          }
        >
          {pendingRequest ? (
            <View style={styles.section}>
              <Notice
                text={translateKey(
                  pendingRequest.requestType === "CAPACITY_ADDON"
                    ? en.subscription.pendingCapacityPayment
                    : pendingRequest.requestType === "RENEWAL"
                      ? en.subscription.pendingRenewalPayment
                      : en.subscription.pendingPlanPayment,
                )}
              />
              {pendingRequest.canCancel ? (
                <Button
                  title={translateKey(en.subscription.cancelPendingRequest)}
                  onPress={() => confirmCancelRequest(pendingRequest.requestId)}
                  loading={busy}
                  disabled={busy}
                  mode={buttonMode.OUTLINE}
                  tranparent
                  textColor={colors.error}
                />
              ) : null}
            </View>
          ) : null}
          {scope.product === "EQUB" && data.finishedCycle ? (
            <Notice text={translateKey(en.subscription.finishedCycle)} />
          ) : null}
          {scope.product === "EQUB" &&
          data.roundsGenerated &&
          !data.finishedCycle ? (
            <Notice text={translateKey(en.subscription.roundsGenerated)} />
          ) : null}
          {data.currentSubscription &&
          !data.finishedCycle &&
          !capacityOptionsAvailable ? (
            <Notice text={translateKey(en.subscription.noPricedAddons)} />
          ) : null}
          <View style={styles.sectionHeading}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.pageTitle, { color: colors.onSurface }]}>
                {translateKey(en.subscription.availablePlans)}
              </Text>
              {scope.product === "EQUB" ? (
                <Text
                  style={{
                    color: colors.onSurfaceVariant,
                    fontSize: scale(11),
                  }}
                >
                  {`Active participants: ${data.currentCount.toLocaleString()}`}
                </Text>
              ) : null}
            </View>
            {data.currentSubscription && !data.finishedCycle ? (
              <Button
                title={translateKey(en.subscription.increaseCapacity)}
                onPress={beginCapacityRequest}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                disabled={
                  !!data.pendingRequest || !capacityOptionsAvailable || busy
                }
                style={styles.capacityButton}
                labelStyle={styles.smallButtonLabel}
              />
            ) : null}
          </View>
          {!data.plans.length ? (
            <View
              style={[
                styles.planCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outline,
                },
              ]}
            >
              <Text style={[styles.planName, { color: colors.onSurface }]}>
                {translateKey(en.subscription.noPlansAvailable)}
              </Text>
              <Text
                style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
              >
                {translateKey(en.subscription.noActivePlans)}
              </Text>
            </View>
          ) : (
            data.plans.map((plan) => (
              <PlanCard
                key={plan.planId}
                product={scope.product}
                plan={plan}
                selected={selected?.planId === plan.planId}
                disabled={
                  !!data.pendingRequest || !data.planChangeAllowed || busy
                }
                onSelect={() => confirmPlanRequest(plan)}
              />
            ))
          )}

          <RequestHistory requests={data.requestHistory} />
        </ScrollView>
      ) : null}
    </View>
  );
}

function Notice({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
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
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 28, gap: 12 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  pageTitle: { fontSize: scale(16), fontFamily: "PlusJakartaSansSemiBold" },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  section: { gap: 8 },
  sectionTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  planCard: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  planHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  planNameWrap: { flex: 1, gap: 2 },
  planName: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  priceValue: { fontSize: scale(15), fontFamily: "PlusJakartaSansSemiBold" },
  price: { alignItems: "flex-end", gap: 2 },
  planDetails: { gap: 0 },
  detailRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    minHeight: 32,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  features: { gap: 4 },
  planButton: { marginBottom: 0 },
  capacityButton: { width: 145, marginBottom: 0 },
  smallButtonLabel: { fontSize: scale(10) },
  notice: { borderWidth: 1, borderRadius: 10, padding: 10 },
  sheetForm: { gap: 12, paddingBottom: 8 },
  amount: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  formActions: { flexDirection: "row", gap: 8 },
  formButton: { flex: 1, marginBottom: 0 },
  historyCard: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 6 },
  historyHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  capacityField: { gap: 1 },
});
