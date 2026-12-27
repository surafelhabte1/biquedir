import { Index as Header } from "@/src/components/common/header";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { StaticSelect } from "@/src/components/common/static-select";
import { StatusIndicator } from "@/src/components/common/status";
import { Text } from "@/src/components/ui/text";
import { ExpandableText } from "@/src/components/ui/expandable-text";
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
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  Text as RNText,
  type StyleProp,
  type TextStyle,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from "react";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { PaymentDetailsFields } from "./payment-details-fields";
import { SubCard, SubRow } from "./subscription-ui";
import {
  Banner,
  IconTile,
  Pill,
  toneColors,
} from "@/src/components/ui/design-kit";
import { CalendarCheck, Lock } from "lucide-react-native";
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

function limit(value: number | string | null, format?: (v: number) => string) {
  if (value === null) return i18n.t(translateKey(en.subscription.unlimited));
  const n = Number(value);
  return format ? format(n) : n.toLocaleString();
}

function PlanCard({
  product,
  plan,
  selected,
  disabled,
  locked,
  onSelect,
}: {
  product: SubscriptionScope["product"];
  plan: SubscriptionPlanOption;
  selected: boolean;
  disabled: boolean;
  /** Plan changes are closed for this cycle: the notice above explains why. */
  locked: boolean;
  onSelect: () => void;
}) {
  const { colors } = useTheme();
  const eligible = plan.eligible && !disabled;
  const current = Boolean(plan.isCurrent);
  const rows: { label: string; value: string }[] =
    product === "EDIR"
      ? [
          {
            label: translateKey(en.subscription.maximumActiveMembers),
            value: limit(plan.memberLimit),
          },
          {
            label: translateKey(
              plan.billingInterval === "YEARLY"
                ? en.subscription.includedSmsYear
                : en.subscription.includedSmsMonth,
            ),
            value: limit(plan.includedSms),
          },
          {
            label: translateKey(en.subscription.maximumEdirAge),
            value:
              plan.maxTenureYears === null
                ? i18n.t(translateKey(en.subscription.unlimited))
                : `${plan.maxTenureYears} years`,
          },
        ]
      : [
          {
            label: translateKey(en.subscription.maximumParticipants),
            value: limit(plan.participantLimit),
          },
          {
            label: translateKey(en.subscription.maximumCyclePool),
            value: limit(plan.maxPoolEtb, (n) => formatEtb(n)),
          },
          {
            label: translateKey(en.subscription.cycleFrequency),
            value:
              plan.cycleFrequency === "DAILY_WEEKLY"
                ? "Daily / weekly"
                : plan.cycleFrequency === "MONTHLY_BIWEEKLY"
                  ? "Monthly / bi-weekly"
                  : (plan.cycleFrequency ?? "-"),
          },
          {
            label: translateKey(en.subscription.includedSmsCycle),
            value: limit(plan.includedSms),
          },
        ];

  return (
    <SubCard
      highlighted={current || selected}
      style={{ opacity: plan.eligible || current || locked ? 1 : 0.72 }}
    >
      <View style={styles.planHeading}>
        <View style={styles.planNameWrap}>
          <View style={styles.planNameRow}>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.planName, { color: colors.onSurface }]}
            >
              {plan.tierName ?? plan.name}
            </Text>
            {current ? (
              <Pill
                label={i18n.t(translateKey(en.subscription.currentPlan))}
                tone="primary"
              />
            ) : null}
          </View>
          {plan.description ||
          (plan.tierName && plan.tierName !== plan.name) ? (
            <ExpandableText
              text={plan.description ?? plan.name}
              style={[styles.planSub, { color: colors.onSurfaceVariant }]}
            />
          ) : null}
        </View>
        <View style={styles.price}>
          <Text
            disableTranslation
            style={[
              styles.priceValue,
              { color: current ? colors.primary : colors.onSurface },
            ]}
          >
            {formatEtb(plan.priceEtb).replace(/\.00$/, "")}
          </Text>
          <Text
            disableTranslation
            style={[styles.planSub, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(
              translateKey(
                product === "EDIR"
                  ? plan.billingInterval === "YEARLY"
                    ? en.subscription.perYear
                    : en.subscription.perMonth
                  : en.subscription.perCycle,
              ),
            )}
          </Text>
        </View>
      </View>
      <View
        style={[styles.planDivider, { backgroundColor: colors.outlineVariant }]}
      />
      {rows.map((row, index) => (
        <SubRow
          key={row.label}
          first={index === 0}
          label={row.label}
          value={row.value}
        />
      ))}
      {plan.features.length ? (
        <View
          style={[styles.features, { borderTopColor: colors.outlineVariant }]}
        >
          {plan.features.map((feature) => (
            <View
              key={feature.key}
              style={[
                styles.featureChip,
                { backgroundColor: colors.surfaceVariant },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.featureText, { color: colors.onSurfaceVariant }]}
              >
                {feature.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {!plan.eligible && plan.reason && !current && !locked ? (
        <Text
          disableTranslation
          style={[styles.planSub, { color: colors.error }]}
        >
          {plan.reason}
        </Text>
      ) : null}
      {current || locked ? null : (
        <Button
          title={translateKey(en.subscription.applyForPlan)}
          onPress={onSelect}
          disabled={!eligible}
          mode={selected ? buttonMode.CONTAINED : buttonMode.OUTLINE}
          textColor={selected ? undefined : colors.primary}
          style={{
            marginBottom: 0,
            marginTop: 6,
            ...(selected ? {} : { borderColor: colors.outlineVariant }),
          }}
          contentStyle={styles.planButtonContent}
          labelStyle={styles.planButtonLabel}
        />
      )}
    </SubCard>
  );
}

/** Why plans can't be changed, and what can still be done. */
function PlanNotice({ finished }: { finished: boolean }) {
  const theme = useTheme();
  const { colors } = theme;
  const tone = toneColors(theme, finished ? "neutral" : "primary");
  return (
    <View
      accessibilityRole="summary"
      style={[
        styles.notice,
        {
          backgroundColor: colors.secondaryContainer,
          borderColor: colors.outlineVariant,
        },
      ]}
    >
      <View style={styles.noticeHead}>
        <IconTile
          icon={finished ? CalendarCheck : Lock}
          tone={finished ? "neutral" : "primary"}
          size={36}
        />
        <View style={styles.noticeCopy}>
          <Text
            disableTranslation
            style={[styles.noticeTitle, { color: colors.onSurface }]}
          >
            {i18n.t(
              translateKey(
                finished
                  ? en.subscription.cycleFinishedTitle
                  : en.subscription.planLockedTitle,
              ),
            )}
          </Text>
          <Text
            disableTranslation
            style={[styles.noticeBody, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(
              translateKey(
                finished
                  ? en.subscription.cycleFinishedBody
                  : en.subscription.planLockedBody,
              ),
            )}
          </Text>
        </View>
      </View>
      {!finished ? (
        <View
          style={[styles.noticeHint, { borderTopColor: colors.outlineVariant }]}
        >
          <Text
            disableTranslation
            style={[styles.noticeBody, { color: tone.fg }]}
          >
            {i18n.t(translateKey(en.subscription.planLockedHint))}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const CAROUSEL_GAP = 10;
/** Screen padding on each side of the plan list. */
const CAROUSEL_INSET = 12;
/** How much of the next card peeks in, so the list reads as swipeable. */
const CAROUSEL_PEEK = 28;

/** Plans side by side, one card per swipe, starting on the current plan. */
function PlanCarousel({
  plans,
  renderPlan,
}: {
  plans: SubscriptionPlanOption[];
  renderPlan: (plan: SubscriptionPlanOption, width: number) => ReactNode;
}) {
  const { colors } = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const single = plans.length === 1;
  const cardWidth = single
    ? screenWidth - CAROUSEL_INSET * 2
    : screenWidth - CAROUSEL_INSET * 2 - CAROUSEL_PEEK;
  const interval = cardWidth + CAROUSEL_GAP;
  const initialIndex = Math.max(
    0,
    plans.findIndex((plan) => plan.isCurrent),
  );
  const [index, setIndex] = useState(initialIndex);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const positioned = useRef(false);

  return (
    <View style={styles.carousel}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        onLayout={() => {
          // contentOffset alone is not reliable on every Android version.
          if (positioned.current || initialIndex === 0) return;
          positioned.current = true;
          scrollRef.current?.scrollTo({
            x: initialIndex * interval,
            animated: false,
          });
        }}
        snapToInterval={interval}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum
        scrollEnabled={!single}
        contentOffset={{ x: initialIndex * interval, y: 0 }}
        onMomentumScrollEnd={(event) =>
          setIndex(
            Math.min(
              plans.length - 1,
              Math.max(
                0,
                Math.round(event.nativeEvent.contentOffset.x / interval),
              ),
            ),
          )
        }
        contentContainerStyle={styles.carouselContent}
      >
        {plans.map((plan) => renderPlan(plan, cardWidth))}
      </ScrollView>
      {plans.length > 1 ? (
        <View style={styles.dots}>
          {plans.map((plan, dotIndex) => (
            <View
              key={plan.planId}
              style={[
                styles.dot,
                dotIndex === index
                  ? { width: 18, backgroundColor: colors.primary }
                  : { backgroundColor: colors.outlineVariant },
              ]}
            />
          ))}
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
    <SubCard title={translateKey(en.subscription.requestStatus)}>
      {requests.map((request, index) => (
        <View
          key={request.requestId}
          style={[
            styles.historyRow,
            index > 0 && {
              borderTopWidth: 1,
              borderStyle: "dashed",
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          <View style={styles.historyCopy}>
            <Text
              disableTranslation
              style={[styles.historyAmount, { color: colors.onSurface }]}
            >
              {formatEtb(request.amountEtb)}
            </Text>
            <Text
              disableTranslation
              numberOfLines={2}
              style={[styles.planSub, { color: colors.onSurfaceVariant }]}
            >
              {i18n.t(translateKey(en.subscription.submitted))}{" "}
              {formatSubscriptionDate(request.submittedAt)}
              {request.reviewNote ? ` · ${request.reviewNote}` : ""}
            </Text>
          </View>
          <StatusIndicator status={request.status} />
        </View>
      ))}
    </SubCard>
  );
}

function PlanRequestForm({
  scope,
  plan,
  currentCount,
  onSubmit,
}: {
  scope: SubscriptionScope;
  plan: SubscriptionPlanOption;
  currentCount: number;
  /** No longer shown: the sheet closes by swipe or its close icon. */
  onCancel?: () => void;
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
      <View
        style={[
          styles.amountCard,
          { backgroundColor: colors.secondaryContainer },
        ]}
      >
        <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
          {billingMode === "PER_ROUND" && scope.product === "EQUB"
            ? translateKey(en.subscription.firstPaymentDueNow)
            : translateKey(en.subscription.paymentAmount)}
        </Text>
        <Text
          disableTranslation
          style={[styles.amountValue, { color: colors.primary }]}
        >
          {amount.replace(/\.00$/, "")}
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
      <Button
        title={translateKey(en.subscription.submitPayment)}
        onPress={() => void submit()}
        loading={submitting}
        disabled={submitting || paymentUploading}
        style={{ marginBottom: 0 }}
        contentStyle={styles.planButtonContent}
        labelStyle={styles.planButtonLabel}
      />
    </View>
  );
}

function CapacityAddonForm({
  scope,
  currentSubscription,
  addonPricing,
  onSubmit,
}: {
  scope: SubscriptionScope;
  currentSubscription: NonNullable<
    AvailableSubscriptionPlans["currentSubscription"]
  >;
  addonPricing: AvailableSubscriptionPlans["addonPricing"];
  /** No longer shown: the sheet closes by swipe or its close icon. */
  onCancel?: () => void;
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
      <Button
        title={translateKey(en.subscription.submitCapacityPayment)}
        onPress={() => void submit()}
        loading={submitting}
        disabled={submitting || paymentUploading}
        style={{ marginBottom: 0 }}
        contentStyle={styles.planButtonContent}
        labelStyle={styles.planButtonLabel}
      />
    </View>
  );
}

export function AvailablePlansScreen({
  scope,
  cycleId,
  action,
}: {
  scope: SubscriptionScope;
  cycleId?: string;
  /** "capacity" opens the capacity sheet once the plans load. */
  action?: string;
}) {
  const { colors } = useTheme();
  const [selected, setSelected] = useState<SubscriptionPlanOption | null>(null);
  const [busy, setBusy] = useState(false);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);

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
  const intervals = [
    ...new Set((data?.plans ?? []).map((plan) => plan.billingInterval)),
  ].filter((value) => value === "YEARLY" || value === "MONTHLY");
  const showIntervalToggle = scope.product === "EDIR" && intervals.length > 1;
  const [interval, setBillingInterval] = useState<string | null>(null);
  const activeInterval =
    interval ??
    data?.plans.find((plan) => plan.isCurrent)?.billingInterval ??
    (intervals.includes("YEARLY") ? "YEARLY" : intervals[0]) ??
    null;
  const visiblePlans = showIntervalToggle
    ? (data?.plans ?? []).filter(
        (plan) => plan.billingInterval === activeInterval,
      )
    : (data?.plans ?? []);
  const canIncreaseCapacity = Boolean(
    data?.currentSubscription &&
    !data.finishedCycle &&
    !data.pendingRequest &&
    capacityOptionsAvailable &&
    !busy,
  );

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
          onSubmit={submitCapacityRequest}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 5 },
        body: { paddingHorizontal: 20 },
      },
    });
  };

  const autoOpened = useRef(false);
  useEffect(() => {
    if (action !== "capacity" || autoOpened.current || !data) return;
    autoOpened.current = true;
    if (canIncreaseCapacity) beginCapacityRequest();
    // beginCapacityRequest reads the latest data on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, data, canIncreaseCapacity]);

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
          {showIntervalToggle ? (
            <View
              style={[
                styles.segment,
                { backgroundColor: colors.surfaceVariant },
              ]}
            >
              {intervals.map((value) => {
                const active = value === activeInterval;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => setBillingInterval(value)}
                    style={[
                      styles.segmentItem,
                      active && {
                        backgroundColor: colors.surface,
                        shadowColor: colors.shadow,
                      },
                      active && styles.segmentActive,
                    ]}
                  >
                    <Text
                      disableTranslation
                      style={[
                        styles.segmentText,
                        {
                          color: active
                            ? colors.primary
                            : colors.onSurfaceVariant,
                        },
                      ]}
                    >
                      {i18n.t(
                        translateKey(
                          value === "YEARLY"
                            ? en.subscription.yearly
                            : en.subscription.monthly,
                        ),
                      )}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
          {pendingRequest ? (
            <View style={styles.section}>
              <Banner
                tone="warning"
                message={i18n.t(
                  translateKey(
                    pendingRequest.requestType === "CAPACITY_ADDON"
                      ? en.subscription.pendingCapacityPayment
                      : pendingRequest.requestType === "RENEWAL"
                        ? en.subscription.pendingRenewalPayment
                        : en.subscription.pendingPlanPayment,
                  ),
                )}
              />
              {pendingRequest.canCancel ? (
                <Button
                  title={translateKey(en.subscription.cancelPendingRequest)}
                  onPress={() => confirmCancelRequest(pendingRequest.requestId)}
                  loading={busy}
                  disabled={busy}
                  mode={buttonMode.OUTLINE}
                  textColor={colors.error}
                  style={{ marginBottom: 0, borderColor: colors.error }}
                  contentStyle={styles.planButtonContent}
                  labelStyle={styles.planButtonLabel}
                />
              ) : null}
            </View>
          ) : null}
          {scope.product === "EQUB" &&
          (data.finishedCycle || data.roundsGenerated) ? (
            <PlanNotice finished={data.finishedCycle} />
          ) : null}
          {scope.product === "EQUB" ? (
            <Text
              disableTranslation
              style={[styles.planSub, { color: colors.onSurfaceVariant }]}
            >
              {`Active participants: ${data.currentCount.toLocaleString()}`}
            </Text>
          ) : null}
          {!visiblePlans.length ? (
            <SubCard>
              <Text
                disableTranslation
                style={[styles.planName, { color: colors.onSurface }]}
              >
                {i18n.t(translateKey(en.subscription.noPlansAvailable))}
              </Text>
              <Text
                disableTranslation
                style={[styles.planSub, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.subscription.noActivePlans))}
              </Text>
            </SubCard>
          ) : (
            <PlanCarousel
              key={activeInterval ?? "all"}
              plans={visiblePlans}
              renderPlan={(plan, width) => (
                <View key={plan.planId} style={{ width }}>
                  <PlanCard
                    product={scope.product}
                    plan={plan}
                    selected={selected?.planId === plan.planId}
                    disabled={
                      !!data.pendingRequest || !data.planChangeAllowed || busy
                    }
                    locked={!data.planChangeAllowed}
                    onSelect={() => confirmPlanRequest(plan)}
                  />
                </View>
              )}
            />
          )}

          <RequestHistory requests={data.requestHistory} />
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 12, paddingBottom: 24, gap: 10 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    padding: 24,
  },
  section: { gap: 8 },
  carousel: { marginHorizontal: -CAROUSEL_INSET, gap: 8 },
  carouselContent: {
    paddingHorizontal: CAROUSEL_INSET,
    gap: CAROUSEL_GAP,
    alignItems: "flex-start",
  },
  dots: { flexDirection: "row", justifyContent: "center", gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  notice: { borderWidth: 1, borderRadius: 16, padding: 12, gap: 10 },
  noticeHead: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  noticeCopy: { flex: 1, minWidth: 0, gap: 2 },
  noticeTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  noticeBody: { fontSize: scale(11), lineHeight: scale(16) },
  noticeHint: {
    borderTopWidth: 1,
    borderStyle: "dashed",
    paddingTop: 10,
    gap: 8,
  },
  segment: { flexDirection: "row", borderRadius: 14, padding: 4, gap: 4 },
  segmentItem: {
    flex: 1,
    height: 38,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentActive: {
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  planHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 12,
  },
  planNameWrap: { flex: 1, minWidth: 0, gap: 2 },
  planNameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  planName: {
    flexShrink: 1,
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  planSub: { fontSize: scale(10.5) },
  price: { alignItems: "flex-end", gap: 1 },
  priceValue: { fontSize: scale(16), fontFamily: "PlusJakartaSansBold" },
  planDivider: { height: 1, marginTop: 6 },
  features: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    borderTopWidth: 1,
    borderStyle: "dashed",
    paddingTop: 10,
  },
  featureChip: { borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
  featureText: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansSemiBold" },
  planButtonContent: { height: 42 },
  planButtonLabel: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  historyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  historyCopy: { flex: 1, minWidth: 0, gap: 1 },
  historyAmount: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  smallButtonLabel: { fontSize: scale(10) },
  sheetForm: { gap: 12, paddingBottom: 8 },
  amountCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  amountValue: { fontSize: scale(17), fontFamily: "PlusJakartaSansBold" },
  amount: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  capacityField: { gap: 1 },
});

/** Text clamped to a few lines, with See more / See less when it overflows. */
