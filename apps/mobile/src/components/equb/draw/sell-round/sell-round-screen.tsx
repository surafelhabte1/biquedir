import { StaticSelect } from "@/src/components/common/static-select";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import Button from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { formatEtb, isPositiveMoney } from "../../setup/types";
import { drawQueryKey, registerBuyRequest, sellRoundForIncome } from "../draw-data";
import { holders, type DrawScope, type EligiblePosition } from "../types";
import { BuyerSpinDialog } from "./buyer-spin-dialog";
import { RegisteredBuyers } from "./registered-buyers";
import { useSellRound } from "./use-sell-round";

type Method = "order" | "spin" | "manual";

const methods: { value: Method; label: string }[] = [
  { value: "order", label: "Registration order" },
  { value: "spin", label: "Spin among registered buyers" },
  { value: "manual", label: "Manual pick" },
];

// Sells a round to a member for equb income instead of drawing it.
export function SellRoundScreen({
  scope,
  round,
  price,
}: {
  scope: DrawScope;
  round: number;
  /** The round sale price from setup; asked for here only when it is not set. */
  price?: string;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const sell = useSellRound(scope, round);
  const [method, setMethod] = useState<Method>("order");
  const [manualPosition, setManualPosition] = useState("");
  const [pickedBuyer, setPickedBuyer] = useState<EligiblePosition | null>(null);
  const [spinOpen, setSpinOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const loading = sell.query.isLoading;

  const buyer: EligiblePosition | undefined =
    method === "order"
      ? sell.ready[0]
      : method === "spin"
        ? (pickedBuyer ?? undefined)
        : sell.eligible.find((p) => String(p.positionNumber) === manualPosition);

  async function register(position: EligiblePosition) {
    setError("");
    try {
      await registerBuyRequest(scope, round, position);
      await sell.reload();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    }
  }

  async function submit() {
    if (!buyer) {
      setError("Select a buyer first.");
      return;
    }
    if (!price && !isPositiveMoney(amount.trim())) {
      setError("Enter the sale price.");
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
        text1: `Round sold for equb income to position #${buyer.positionNumber}.`,
      });
      router.back();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  if (sell.query.error) {
    return (
      <WorkspaceMessage
        title="Buyers unavailable"
        description="We couldn't load this round's buyers. Go back and try again."
      />
    );
  }

  const info = (text: string) => (
    <Text
      disableTranslation
      className="rounded-xl p-3 text-sm"
      style={{ backgroundColor: colors.surfaceVariant, color: colors.onSurfaceVariant }}
    >
      {text}
    </Text>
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
        <RegisteredBuyers
          registered={sell.registered}
          canRegister={sell.canRegister}
          loading={loading}
          onRegister={register}
        />

        <StaticSelect
          label="Buyer chosen by"
          placeholder="Select a method"
          options={methods}
          value={method}
          onChangeText={(value) => {
            setMethod(value as Method);
            setError("");
          }}
        />

        {method === "manual" ? (
          <StaticSelect
            label="Buyer"
            placeholder="Select a position"
            options={sell.eligible.map((p) => ({
              value: String(p.positionNumber),
              label: `#${p.positionNumber} · ${holders(p)}`,
            }))}
            value={manualPosition || undefined}
            onChangeText={setManualPosition}
          />
        ) : null}

        {method !== "manual" && buyer ? info(`Buyer: #${buyer.positionNumber} · ${holders(buyer)}`) : null}
        {method === "order" && !loading && !buyer ? info("No registered buyer has paid this round yet.") : null}
        {method === "spin" && !loading && !buyer && sell.ready.length < 2
          ? info("A spin needs at least two registered buyers who have paid this round.")
          : null}

        {price ? (
          info(`Sale price: ${formatEtb(price)}`)
        ) : (
          <TextInput
            label="Sale price (ETB)"
            mode={textInputMode.OUTLINE}
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
          />
        )}
        <TextInput
          label="Notes (optional)"
          mode={textInputMode.OUTLINE}
          maxLength={1000}
          value={notes}
          onChangeText={setNotes}
        />

        {error ? (
          <Text disableTranslation style={[styles.error, { color: colors.error }]}>
            {error}
          </Text>
        ) : null}

        {method === "spin" ? (
          <Button
            title={buyer ? "Spin again" : "Spin for buyer"}
            onPress={() => setSpinOpen(true)}
            disabled={saving || sell.ready.length < 2}
          />
        ) : null}
        {method !== "spin" || buyer ? (
          <Button
            title={saving ? "Recording…" : "Confirm sale"}
            onPress={() => void submit()}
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
});
