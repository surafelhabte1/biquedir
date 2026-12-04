import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import { Index as Header } from "@/src/components/common/header";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scale } from "react-native-size-matters";
import {
  formatMoney,
  LoadingWorkspace,
  WorkspaceMessage,
} from "../workspace-shared";
import {
  fetchPayoutDetail,
  payoutBasePath,
  payoutRecordsPath,
  payoutRecordsQueryKey,
  type PayoutScope,
} from "./payout-data";
import { PayoutSignatures } from "./payout-signatures";
import { PayoutSummary } from "./payout-summary";
import { PayoutDisbursementForm } from "./payout-disbursement-form";
import { PayoutSellTurnForm } from "./payout-sell-turn-form";
import { payoutMethodLabel } from "./payout-card";
import { useState } from "react";

const roleLabels: Record<string, string> = {
  WINNER: "Winner",
  CHAIRPERSON: "Chairperson",
  SECRETARY: "Secretary",
  COLLECTOR: "Collector",
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(date);
}

export function PayoutDetailScreen({
  scope,
  payoutId,
  canManage,
  onBack,
}: {
  scope: PayoutScope;
  payoutId: string;
  canManage: boolean;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const [busy, setBusy] = useState(false);
  const [keepTurn, setKeepTurn] = useState(false);
  const [codes, setCodes] =
    useState<Array<{ role: string; code: string; label: string }>>();
  const base = payoutBasePath(scope);
  const detailQuery = useQuery({
    queryKey: [...payoutRecordsQueryKey(scope), payoutId],
    queryFn: () => fetchPayoutDetail(scope, payoutId),
    retry: false,
  });
  const detail = detailQuery.data;

  async function refresh() {
    await Promise.all([
      detailQuery.refetch(),
      queryClient.invalidateQueries({ queryKey: payoutRecordsQueryKey(scope) }),
    ]);
  }

  async function requestCodes() {
    setBusy(true);
    try {
      const result = await apiRequest<{
        demoCodes: Array<{ role: string; code: string; label: string }>;
      }>(`${base}/payouts/${encodeURIComponent(payoutId)}/signatures/codes`, {
        method: "POST",
        data: {},
      });
      setCodes(result.demoCodes);
      await detailQuery.refetch();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Could not request signature codes",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setBusy(false);
    }
  }

  async function sign(role: string, code: string) {
    if (!/^\d{6}$/.test(code)) {
      Toast.show({ type: "error", text1: "Enter the six-digit code." });
      return false;
    }
    setBusy(true);
    try {
      await apiRequest(
        `${base}/payouts/${encodeURIComponent(payoutId)}/signatures`,
        { method: "POST", data: { role, code } },
      );
      await refresh();
      Toast.show({
        type: "success",
        text1: `${roleLabels[role] ?? role} signed`,
      });
      return true;
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Could not sign payout",
        text2: getErrorMessage(error, "Please try again."),
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  function openDisbursementForm() {
    if (!detail || !canManage) return;
    openBottomSheet({
      title: <Text disableTranslation>Record payment to winner</Text>,
      snapPoints: ["85%"],
      children: (
        <PayoutDisbursementForm
          scope={scope}
          detail={detail}
          onCancel={closeBottomSheet}
          onSaved={() => {
            closeBottomSheet();
            void refresh();
          }}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  }

  function openSellForm() {
    if (!detail || !canManage) return;
    openBottomSheet({
      title: <Text disableTranslation>Sell turn</Text>,
      snapPoints: ["85%"],
      children: (
        <PayoutSellTurnForm
          scope={scope}
          detail={detail}
          onCancel={closeBottomSheet}
          onSaved={() => {
            closeBottomSheet();
            setKeepTurn(false);
            void refresh();
          }}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  }

  async function finishPayout() {
    if (!detail) return;
    setBusy(true);
    try {
      await apiRequest(
        `${payoutRecordsPath(scope)}/${encodeURIComponent(payoutId)}/finish`,
        { method: "POST", data: {} },
      );
      await refresh();
      Toast.show({ type: "success", text1: "Payout finished" });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Could not finish payout",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setBusy(false);
    }
  }

  function confirmFinishPayout() {
    if (busy) return;
    openConfirmationModal({
      title: "Finish payout?",
      content: "This payout will be closed even if the pot never filled.",
      okButtonText: "Finish payout",
      cancelButtonText: "Cancel",
      onOk: () => void finishPayout(),
      onCancel: () => {},
    });
    openModal({
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
    });
  }

  if (detailQuery.isLoading)
    return <LoadingWorkspace label="Loading payout..." />;
  if (detailQuery.error || !detail) {
    return (
      <WorkspaceMessage
        title="Payout unavailable"
        description="We could not load this payout. Check your connection and try again."
        action={
          <View style={{ gap: 8 }}>
            <Button
              title="Back"
              onPress={onBack}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
            <Button
              title="Try again"
              onPress={() => void detailQuery.refetch()}
              loading={detailQuery.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          </View>
        }
      />
    );
  }

  const fullySigned =
    detail.signatures.length > 0 &&
    detail.signatures.every((signature) => signature.signed);
  const hasSigned = detail.signatures.some((signature) => signature.signed);
  const paid = Number(detail.paidAmount);
  const available = Math.max(0, Number(detail.collectedAmount) - paid);
  const showSignatureSection =
    detail.decision !== "DRAWN" ||
    keepTurn ||
    hasSigned ||
    paid > 0 ||
    detail.finished;
  const allowKeepOrSell =
    detail.decision === "DRAWN" &&
    !detail.finished &&
    paid === 0 &&
    !hasSigned &&
    !keepTurn;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
    >
      <Header
        title={`Round ${detail.period} payout`}
        onBackPress={onBack}
        showBackIcon
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 30, gap: 14 }}
        showsVerticalScrollIndicator={false}
      >
        <PayoutSummary detail={detail} />

        {allowKeepOrSell ? (
          <View
            style={[
              styles.callout,
              { backgroundColor: colors.surface, borderColor: colors.outline },
            ]}
          >
            <Text
              disableTranslation
              style={{
                color: colors.onSurface,
                fontFamily: "PlusJakartaSansSemiBold",
                fontSize: scale(12),
              }}
            >
              Do you want to sell this turn?
            </Text>
            <View style={styles.buttonRow}>
              <Button
                title="Sell turn"
                onPress={openSellForm}
                disabled={!canManage}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                style={styles.actionButton}
                contentStyle={{ height: 44 }}
              />
              <Button
                title="Keep"
                onPress={() => setKeepTurn(true)}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                style={styles.actionButton}
                contentStyle={{ height: 44 }}
              />
            </View>
          </View>
        ) : null}

        {showSignatureSection ? (
          <View
            style={[
              styles.section,
              { backgroundColor: colors.surface, borderColor: colors.outline },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.sectionTitle, { color: colors.onSurface }]}
            >
              Signatures
            </Text>
            <PayoutSignatures
              signatures={detail.signatures}
              finished={detail.finished}
              busy={busy}
              codes={codes}
              onRequestCodes={() => void requestCodes()}
              onSign={sign}
            />
          </View>
        ) : null}

        {detail.disbursements.length ? (
          <View
            style={[
              styles.section,
              { backgroundColor: colors.surface, borderColor: colors.outline },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.sectionTitle, { color: colors.onSurface }]}
            >
              Payments to the winner
            </Text>
            {detail.disbursements.map((disbursement) => (
              <View
                key={disbursement.fulfillmentId}
                style={[
                  styles.payment,
                  { borderTopColor: colors.outlineVariant },
                ]}
              >
                <View style={styles.paymentTop}>
                  <Text
                    disableTranslation
                    style={{
                      color: colors.onSurface,
                      fontFamily: "PlusJakartaSansSemiBold",
                      fontSize: scale(11),
                    }}
                  >
                    {formatMoney(disbursement.amount, detail.currency)}
                  </Text>
                  <Text
                    disableTranslation
                    style={{
                      color: colors.onSurfaceVariant,
                      fontSize: scale(10),
                    }}
                  >
                    {formatDate(disbursement.paidAt)}
                  </Text>
                </View>
                <Text
                  disableTranslation
                  style={{
                    color: colors.onSurfaceVariant,
                    fontSize: scale(10),
                  }}
                >
                  {payoutMethodLabel(disbursement.paymentMethod)}
                  {disbursement.reference ? ` · ${disbursement.reference}` : ""}
                </Text>
                {disbursement.recordedBy ? (
                  <Text
                    disableTranslation
                    style={{
                      color: colors.onSurfaceVariant,
                      fontSize: scale(10),
                    }}
                  >
                    Recorded by {disbursement.recordedBy}
                  </Text>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}

        {showSignatureSection && !detail.finished && canManage ? (
          <View style={styles.buttonRow}>
            <Button
              title={paid > 0 ? "Add payment" : "Pay the winner"}
              onPress={openDisbursementForm}
              disabled={busy || !fullySigned || available <= 0}
              style={styles.actionButton}
            />
            {paid > 0 ? (
              <Button
                title="Finish"
                onPress={confirmFinishPayout}
                disabled={busy}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                style={styles.actionButton}
              />
            ) : null}
          </View>
        ) : null}

        {showSignatureSection &&
        fullySigned &&
        available <= 0 &&
        !detail.finished ? (
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            Everything collected has been paid out. More can be handed over as
            late savings arrive.
          </Text>
        ) : null}

        {detail.finished ? (
          <Text
            disableTranslation
            style={{
              color: colors.primary,
              fontFamily: "PlusJakartaSansSemiBold",
              fontSize: scale(11),
            }}
          >
            Payout finished
          </Text>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  section: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  sectionTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  callout: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    flex: 1,
    marginBottom: 0,
  },
  payment: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 3,
  },
  paymentTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
});
