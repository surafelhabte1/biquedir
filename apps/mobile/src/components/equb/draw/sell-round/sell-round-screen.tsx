import i18n from "@/i18n";
import { StaticSelect } from "@/src/components/common/static-select";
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
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { isPositiveMoney } from "../../setup/types";
import {
  drawQueryKey,
  registerBuyRequest,
  sellRoundForIncome,
} from "../draw-data";
import { holders, type DrawScope, type EligiblePosition } from "../types";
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
    label: translateKey(en.equb.draw.spinAmongRegisteredBuyers),
  },
  { value: "manual", label: translateKey(en.equb.draw.manualPick) },
];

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

  async function register(position: EligiblePosition) {
    setError("");
    try {
      await registerBuyRequest(scope, round, position);
      await sell.reload();
    } catch (requestError) {
      setError(
        getErrorMessage(
          requestError,
          translateKey(en.common.unknownErrorOccured),
        ),
      );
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

  const info = (text: string) => (
    <Text
      disableTranslation
      className="rounded-xl p-3 text-sm"
      style={{
        backgroundColor: colors.surfaceVariant,
        color: colors.onSurfaceVariant,
      }}
    >
      {text}
    </Text>
  );

  const errorInfo = (text: string) => (
    <View
      accessibilityRole="alert"
      style={[styles.errorBanner, { backgroundColor: colors.errorContainer }]}
    >
      <Text disableTranslation style={{ color: colors.onErrorContainer }}>
        {text}
      </Text>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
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

        <RegisteredBuyers
          registered={sell.registered}
          canRegister={sell.canRegister}
          loading={loading}
          onRegister={register}
        />

        <StaticSelect
          label={translateKey(en.equb.draw.buyerChosenBy)}
          placeholder={translateKey(en.equb.draw.selectAMethod)}
          options={methods}
          value={method}
          onChangeText={(value) => {
            setMethod(value as Method);
            setError("");
          }}
        />

        {method === "manual" && sell.eligible.length > 0 ? (
          <StaticSelect
            label={translateKey(en.common.position)}
            placeholder={translateKey(en.equb.members.selectAPosition)}
            options={sell.eligible.map((p) => ({
              value: String(p.positionNumber),
              label: `#${p.positionNumber} · ${holders(p)}`,
            }))}
            value={manualPosition || undefined}
            onChangeText={setManualPosition}
          />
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

        {method !== "manual" && buyer
          ? info(
              `${i18n.t(translateKey(en.equb.draw.buyer))}: #${buyer.positionNumber} · ${holders(buyer)}`,
            )
          : null}
        {method === "order" && !loading && !buyer
          ? errorInfo(
              i18n.t(
                translateKey(en.equb.draw.noRegisteredBuyerHasPaidThisRoundYet),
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

        {price ? (
          info(
            `${i18n.t(translateKey(en.equb.draw.salePrice))}: ${formatCurrency(price, currency)}`,
          )
        ) : (
          <TextInput
            label={i18n.t(translateKey(en.equb.draw.salePriceCurrency), {
              currency,
            })}
            mode={textInputMode.OUTLINE}
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
          />
        )}
        <TextArea
          label={translateKey(en.equb.draw.notesOptional)}
          mode={textInputMode.OUTLINE}
          maxLength={1000}
          value={notes}
          onChangeText={setNotes}
          numberOfLines={2}
        />

        {error ? (
          <Text
            disableTranslation
            style={[styles.error, { color: colors.error }]}
          >
            {error}
          </Text>
        ) : null}

        {method === "spin" ? (
          <Button
            title={
              buyer
                ? translateKey(en.equb.draw.spinAgain)
                : translateKey(en.equb.draw.spinForBuyer)
            }
            onPress={() => setSpinOpen(true)}
            disabled={saving || sell.ready.length < 2}
            mode={buttonMode.OUTLINE}
            textColor={colors.primary}
          />
        ) : null}
        {method !== "spin" || buyer ? (
          <Button
            title={
              saving
                ? translateKey(en.equb.draw.recordingSale)
                : translateKey(en.equb.draw.confirmSale)
            }
            onPress={requestSaleConfirmation}
            loading={saving}
            disabled={saving || !buyer}
          />
        ) : null}
      </ScrollView>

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
    paddingBottom: 32,
    gap: 12,
  },
  error: { fontSize: scale(12) },
  errorBanner: { borderRadius: 12, padding: 12 },
  loadError: { borderRadius: 12, padding: 12, gap: 8 },
  errorTitle: { fontFamily: "PlusJakartaSansSemiBold" },
});
