import i18n from "@/i18n";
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
  InfoRow,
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
import { EvidencePreview } from "@/src/components/edir/contributions/evidence-preview";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { payoutMethodLabel } from "./payout-card";
import { useState } from "react";
import { Copy } from "lucide-react-native";
import * as Clipboard from "expo-clipboard";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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

async function copyPaymentReference(reference: string) {
  try {
    await Clipboard.setStringAsync(reference);
    Toast.show({
      type: "success",
      text1: translateKey(en.common.copiedToClipboard),
    });
  } catch (error) {
    Toast.show({
      type: "error",
      text1: translateKey(en.common.couldNotCopyToClipboard),
      text2: getErrorMessage(
        error,
        translateKey(en.common.somethingWentWrong),
      ),
    });
  }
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
        text1: translateKey(en.equb.payouts.couldNotRequestSignatureCodes),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setBusy(false);
    }
  }

  async function sign(role: string, code: string) {
    if (!/^\d{6}$/.test(code)) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.payouts.enterTheSixDigitCode),
      });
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
        text1: i18n.t(translateKey(en.equb.valueSigned), {
          value0: roleLabels[role] ?? role,
        }),
      });
      return true;
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.payouts.couldNotSignPayout),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  function openDisbursementForm() {
    if (!detail || !canManage) return;
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {translateKey(en.equb.payouts.recordPaymentToWinner)}
        </Text>
      ),
      snapPoints: "auto",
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
      title: (
        <Text disableTranslation style={{ fontWeight: "bold" }}>
          {translateKey(en.equb.payouts.sellTurn)}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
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
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.payouts.payoutFinished),
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.payouts.couldNotFinishPayout),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setBusy(false);
    }
  }

  function confirmFinishPayout() {
    if (busy) return;
    openConfirmationModal({
      title: translateKey(en.equb.payouts.finishPayout),
      content: translateKey(
        en.equb.payouts.thisPayoutWillBeClosedEvenIfThePotNeverFilled,
      ),
      okButtonText: translateKey(en.equb.payouts.finishPayout2),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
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
    return (
      <LoadingWorkspace label={translateKey(en.equb.payouts.loadingPayout)} />
    );
  if (detailQuery.error || !detail) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.payouts.payoutUnavailable)}
        description={translateKey(
          en.equb.payouts
            .weCouldNotLoadThisPayoutCheckYourConnectionAndTryAgain,
        )}
        action={
          <View style={{ gap: 8 }}>
            <Button
              title={translateKey(en.equb.payout.back, "equb.payout.back")}
              onPress={onBack}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
            <Button
              title={translateKey(en.common.tryAgain)}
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
  const paymentDetails = detail.disbursements.length ? (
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
        {i18n.t(translateKey(en.equb.payouts.paymentsToTheWinner))}
      </Text>
      {detail.disbursements.map((disbursement) => (
        <View
          key={disbursement.fulfillmentId}
          style={[styles.payment, { borderBottomColor: colors.outlineVariant }]}
        >
          <InfoRow
            label={i18n.t(translateKey(en.common.amount))}
            value={formatMoney(disbursement.amount, detail.currency)}
          />
          <InfoRow
            label={i18n.t(translateKey(en.edir.contributions.datePaid))}
            value={formatDate(disbursement.paidAt)}
          />
          <InfoRow
            label={i18n.t(translateKey(en.edir.contributions.paymentMethod))}
            value={i18n.t(translateKey(payoutMethodLabel(disbursement.paymentMethod)))}
          />
          {disbursement.reference ? (
            <InfoRow
              label={i18n.t(translateKey(en.common.reference))}
              value={disbursement.reference}
              rightAccessory={
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={translateKey(
                    en.common.copyTransactionReference,
                  )}
                  onPress={() =>
                    void copyPaymentReference(disbursement.reference ?? "")
                  }
                  style={styles.copyReferenceButton}
                >
                  <Copy size={16} color={colors.primary} />
                </TouchableOpacity>
              }
            />
          ) : null}
          {disbursement.recordedBy ? (
            <InfoRow
              label={i18n.t(translateKey(en.equb.collection.recordedBy))}
              value={disbursement.recordedBy}
            />
          ) : null}
          {disbursement.evidence ? (
            <View style={styles.paymentEvidence}>
              <EvidencePreview
                tenantId={scope.tenantId}
                fileId={disbursement.evidence}
              />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  ) : null;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
    >
      <Header
        title={i18n.t(translateKey(en.equb.roundValuePayout), {
          value0: detail.period,
        })}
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
              {translateKey(en.equb.payouts.doYouWantToSellThisTurn)}
            </Text>
            <View style={styles.buttonRow}>
              <Button
                title={translateKey(en.equb.payouts.sellTurn)}
                onPress={openSellForm}
                disabled={!canManage}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                style={styles.actionButton}
                contentStyle={{ height: 44 }}
              />
              <Button
                title={translateKey(en.equb.payouts.keep, "equb.payouts.keep")}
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
              {translateKey(
                en.equb.payouts.signatures,
                "equb.payouts.signatures",
              )}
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

        {!detail.finished ? paymentDetails : null}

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
                title={translateKey(
                  en.equb.payouts.finish,
                  "equb.payouts.finish",
                )}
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
          <Text style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
            {translateKey(
              en.equb.payouts
                .everythingCollectedHasBeenPaidOutMoreCanBeHandedOverAsLateSavingsArrive,
            )}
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
            {translateKey(en.equb.payouts.payoutFinished)}
          </Text>
        ) : null}
        {detail.finished ? paymentDetails : null}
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 10,
    gap: 2,
  },
  paymentEvidence: { paddingTop: 6 },
  copyReferenceButton: {
    padding: 6,
  },
});
