import i18n from "@/i18n";
import { Banner } from "@/src/components/ui/design-kit";
import { PenaltyMemberSelectionScreen } from "@/src/components/edir/contributions/penalty-member-selection-screen";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import {
  Dimensions,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { ChevronDown } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { isPositiveMoney } from "../../setup/types";
import {
  drawQueryKey,
  cancelBuyRequest,
  registerBuyRequest,
  sellRoundForIncome,
} from "../draw-data";
import {
  holders,
  type BuyRequest,
  type DrawScope,
  type EligiblePosition,
} from "../types";
import { BuyerSpinDialog } from "./buyer-spin-dialog";
import { RegisteredBuyers } from "./registered-buyers";
import { useSellRound } from "./use-sell-round";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type Method = "order" | "spin" | "manual";

const formatCurrency = (value: string, currency: string) =>
  new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(
    Number(value),
  );

const methods: { value: Method; label: string }[] = [
  { value: "order", label: translateKey(en.equb.draw.registrationOrder) },
  {
    value: "spin",
    label: translateKey(en.equb.draw.spin),
  },
  { value: "manual", label: translateKey(en.equb.draw.manualPick) },
];

const initials = (name: string) =>
  name
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "?";

function MethodSegment({
  value,
  onChange,
}: {
  value: Method;
  onChange: (value: Method) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      style={[
        styles.segment,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      {methods.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            style={[
              styles.segmentItem,
              selected ? { backgroundColor: colors.primaryContainer } : null,
            ]}
          >
            <Text
              disableTranslation
              numberOfLines={1}
              style={[
                styles.segmentText,
                {
                  color: selected ? colors.primary : colors.onSurfaceVariant,
                  fontFamily: selected
                    ? "PlusJakartaSansBold"
                    : "PlusJakartaSansMedium",
                },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function BuyerCard({
  buyer,
  placeholder,
  chevron,
}: {
  buyer?: EligiblePosition;
  placeholder: string;
  chevron?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.buyerCard,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      {buyer ? (
        <View
          style={[styles.avatar, { backgroundColor: colors.primaryContainer }]}
        >
          <Text
            disableTranslation
            style={[styles.avatarText, { color: colors.primary }]}
          >
            {initials(holders(buyer))}
          </Text>
        </View>
      ) : null}
      <Text
        disableTranslation
        numberOfLines={1}
        style={[
          styles.buyerText,
          { color: buyer ? colors.onSurface : colors.onSurfaceVariant },
        ]}
      >
        {buyer
          ? `${i18n.t(translateKey(en.common.position))} #${buyer.positionNumber} · ${holders(buyer)}`
          : placeholder}
      </Text>
      {chevron ? (
        <ChevronDown size={18} color={colors.onSurfaceVariant} />
      ) : null}
    </View>
  );
}

// Sells a round to a member for equb income instead of drawing it.
export function SellRoundScreen({
  scope,
  round,
  price,
  currency = "ETB",
}: {
  scope: DrawScope;
  round: number;
  /** The round sale price from setup; asked for here only when it is not set. */
  price?: string;
  currency?: string;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const sell = useSellRound(scope, round);
  const [method, setMethod] = useState<Method>("order");
  const [manualPosition, setManualPosition] = useState("");
  const [pickedBuyer, setPickedBuyer] = useState<EligiblePosition | null>(null);
  const [spinOpen, setSpinOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const loading = sell.query.isFetching;

  const buyer: EligiblePosition | undefined =
    method === "order"
      ? sell.ready[0]
      : method === "spin"
        ? (pickedBuyer ?? undefined)
        : sell.eligible.find(
            (p) => String(p.positionNumber) === manualPosition,
          );

  async function saveBuyers(changes: {
    register: EligiblePosition[];
    cancel: BuyRequest[];
  }) {
    setError("");
    try {
      for (const request of changes.cancel) {
        await cancelBuyRequest(scope, request.buyRequestId);
      }
      // One at a time, so the registration order matches the order picked.
      for (const position of changes.register) {
        await registerBuyRequest(scope, round, position);
      }
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          translateKey(en.common.unknownErrorOccured),
        ),
      );
    } finally {
      await sell.reload();
    }
  }

  async function submit() {
    if (!buyer) {
      setError(translateKey(en.equb.draw.selectABuyerFirst));
      return;
    }
    if (!price && !isPositiveMoney(amount.trim())) {
      setError(translateKey(en.equb.draw.enterTheSalePrice));
      return;
    }
    setError("");
    setSaving(true);
    try {
      await sellRoundForIncome(scope, round, {
        buyerPositionNumber: buyer.positionNumber,
        buyerMemberId: buyer.memberId,
        ...(price ? {} : { amount: amount.trim() }),
        notes: notes.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: drawQueryKey(scope) });
      Toast.show({
        type: "success",
        text1: i18n.t(
          translateKey(en.equb.roundSoldForEqubIncomeToPositionValue),
          { value0: buyer.positionNumber },
        ),
      });
      router.back();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  function requestSaleConfirmation() {
    if (!buyer) {
      setError(translateKey(en.equb.draw.selectABuyerFirst));
      return;
    }
    if (!price && !isPositiveMoney(amount.trim())) {
      setError(translateKey(en.equb.draw.enterTheSalePrice));
      return;
    }

    setError("");
    openConfirmationModal({
      title: translateKey(en.equb.draw.confirmSale),
      content: i18n.t(translateKey(en.equb.draw.confirmSalePrompt), {
        round,
        positionNumber: buyer.positionNumber,
        buyerName: holders(buyer),
      }),
      okButtonText: translateKey(en.equb.draw.confirmSale),
      cancelButtonText: translateKey(en.common.cancel),
      onOk: () => void submit(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  // Only render the Buyer section when it has something in it, so an empty
  // block does not add a gap.
  const showBuyerSection =
    (method === "order" && (buyer || !loading)) ||
    (method === "manual" &&
      (sell.eligible.length > 0 || (!loading && !sell.query.error))) ||
    (method === "spin" && (buyer || (!loading && sell.ready.length < 2)));

  function openBuyerSheet() {
    useBottomSheetStore.getState().openBottomSheet({
      title: translateKey(en.equb.draw.buyer),
      snapPoints: "auto",
      scrollableContent: false,
      showCloseIcon: true,
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
      children: (
        <PenaltyMemberSelectionScreen
          embedded
          singleSelect
          listMaxHeight={Dimensions.get("window").height * 0.5}
          members={sell.eligible.map((p) => ({
            membershipId: String(p.positionNumber),
            memberNumber: String(p.positionNumber),
            memberName: holders(p),
          }))}
          selectedMembershipIds={manualPosition ? [manualPosition] : []}
          confirmButtonLabel={translateKey(en.common.select)}
          onConfirm={(ids) => {
            useBottomSheetStore.getState().closeBottomSheet();
            if (ids[0]) setManualPosition(ids[0]);
          }}
        />
      ),
    });
  }

  const info = (text: string) => <Banner message={text} />;

  const errorInfo = (text: string) => <Banner tone="danger" message={text} />;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.surface }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {sell.query.error ? (
          <View
            style={[
              styles.loadError,
              { backgroundColor: colors.errorContainer },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.errorTitle, { color: colors.onErrorContainer }]}
            >
              {translateKey(en.equb.draw.buyersUnavailable)}
            </Text>
            <Text disableTranslation style={{ color: colors.onErrorContainer }}>
              {getErrorMessage(
                sell.query.error,
                translateKey(en.equb.draw.couldNotLoadRoundBuyers),
              )}
            </Text>
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => void sell.reload()}
              loading={sell.query.isFetching}
              disabled={sell.query.isFetching}
              style={{ marginBottom: 0 }}
            />
          </View>
        ) : null}

        <View style={styles.field}>
          <Text
            disableTranslation
            style={[styles.label, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.equb.draw.buyerChosenBy)}
          </Text>
          <MethodSegment
            value={method}
            onChange={(value) => {
              setMethod(value);
              setError("");
            }}
          />
        </View>

        <RegisteredBuyers
          registered={sell.registered}
          canRegister={sell.canRegister}
          loading={loading}
          onSave={saveBuyers}
          selectedPosition={
            method === "manual" ? undefined : buyer?.positionNumber
          }
        />

        {showBuyerSection ? (
          <View style={styles.field}>
            {(method === "order" && buyer) ||
            (method === "manual" && sell.eligible.length > 0) ? (
              <Text
                disableTranslation
                style={[styles.label, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.equb.draw.buyer)}
              </Text>
            ) : null}
            {method === "manual" && sell.eligible.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={i18n.t(translateKey(en.equb.draw.buyer))}
                onPress={openBuyerSheet}
                style={styles.buyerPressable}
              >
                <View pointerEvents="none">
                  <BuyerCard
                    buyer={buyer}
                    placeholder={i18n.t(
                      translateKey(en.equb.members.selectAPosition),
                    )}
                    chevron
                  />
                </View>
              </Pressable>
            ) : method === "order" && buyer ? (
              <BuyerCard buyer={buyer} placeholder="" />
            ) : null}
            {method === "manual" &&
            sell.eligible.length === 0 &&
            !loading &&
            !sell.query.error
              ? errorInfo(
                  i18n.t(
                    translateKey(en.equb.draw.noEligiblePositionsForThisRound),
                  ),
                )
              : null}
            {method === "order" && !loading && !buyer
              ? errorInfo(
                  i18n.t(
                    translateKey(
                      en.equb.draw.noRegisteredBuyerHasPaidThisRoundYet,
                    ),
                  ),
                )
              : null}
            {method === "spin" && !loading && !buyer && sell.ready.length < 2
              ? errorInfo(
                  i18n.t(
                    translateKey(
                      en.equb.draw
                        .aSpinNeedsAtLeastTwoRegisteredBuyersWhoHavePaidThisRound,
                    ),
                  ),
                )
              : null}
            {method === "spin" && buyer ? (
              <Button
                title={translateKey(en.equb.draw.spinAgain)}
                onPress={() => setSpinOpen(true)}
                disabled={saving || sell.ready.length < 2}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                style={{ marginBottom: 0 }}
              />
            ) : null}
          </View>
        ) : null}

        {price ? (
          info(
            `${i18n.t(translateKey(en.equb.draw.salePrice))}: ${formatCurrency(price, currency)}`,
          )
        ) : (
          <View style={styles.priceInput}>
            <TextInput
              label={i18n.t(translateKey(en.equb.draw.salePriceCurrency), {
                currency,
              })}
              mode={textInputMode.OUTLINE}
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />
          </View>
        )}
        {info(i18n.t(translateKey(en.equb.draw.salePriceHint)))}
        <TextArea
          label={translateKey(en.equb.draw.notesOptional)}
          mode={textInputMode.OUTLINE}
          minRows={3}
          maxLength={1000}
          value={notes}
          onChangeText={setNotes}
        />

        {error ? (
          <Text
            disableTranslation
            style={[styles.error, { color: colors.error }]}
          >
            {error}
          </Text>
        ) : null}
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.outlineVariant,
          },
        ]}
      >
        {method === "spin" && !buyer ? (
          <Button
            title={translateKey(en.equb.draw.spinForBuyer)}
            onPress={() => setSpinOpen(true)}
            disabled={saving || sell.ready.length < 2}
            style={{ marginBottom: 0 }}
          />
        ) : (
          <Button
            title={
              saving
                ? translateKey(en.equb.draw.recordingSale)
                : translateKey(en.equb.draw.confirmSale)
            }
            onPress={requestSaleConfirmation}
            loading={saving}
            disabled={saving || !buyer}
            style={{ marginBottom: 0 }}
          />
        )}
      </View>

      <BuyerSpinDialog
        visible={spinOpen}
        round={round}
        entries={sell.ready}
        onClose={() => setSpinOpen(false)}
        onPicked={(picked) => {
          setPickedBuyer(picked);
          setSpinOpen(false);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 20,
    gap: 10,
  },
  field: { gap: 4 },
  buyerPressable: { width: "100%" },
  priceInput: { marginTop: -6 },
  label: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  segment: {
    flexDirection: "row",
    borderWidth: 1,
    borderRadius: 12,
    padding: 3,
    gap: 3,
  },
  segmentItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  segmentText: { fontSize: scale(11.5) },
  buyerCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  buyerText: {
    flex: 1,
    minWidth: 0,
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  error: { fontSize: scale(12) },
  errorBanner: { borderRadius: 12, padding: 12 },
  loadError: { borderRadius: 14, padding: 14, gap: 8 },
  errorTitle: { fontFamily: "PlusJakartaSansSemiBold" },
});
