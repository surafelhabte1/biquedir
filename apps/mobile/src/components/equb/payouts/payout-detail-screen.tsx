import i18n from "@/i18n";
import {
  formatDate,
  toIsoTimestamp,
} from "@/src/components/edir/contributions/types";

// "Dec 24, 2026 / Tahsas 15, 2019": Gregorian first, then Ethiopian.
function formatPaidDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(toIsoTimestamp(value));
  if (Number.isNaN(date.getTime())) return formatDate(value);
  const gregorian = new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeZone: "Africa/Addis_Ababa",
  }).format(date);
  return `${gregorian} / ${formatDate(value)}`;
}
import { Repeat } from "lucide-react-native";
import { Banner, IconTile, Pill } from "@/src/components/ui/design-kit";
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
import {
  PayoutSellTurnForm,
  type SellTurnValues,
} from "./payout-sell-turn-form";
import { EvidencePreview } from "@/src/components/edir/contributions/evidence-preview";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { payoutMethodLabel } from "./payout-card";
import { useState, type ReactNode } from "react";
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
      text2: getErrorMessage(error, translateKey(en.common.somethingWentWrong)),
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
    const unpaid = Math.max(
      0,
      Number(detail.collectedAmount) - Number(detail.paidAmount),
    );
    openBottomSheet({
      title: (
        <View style={styles.sheetTitle}>
          <Text
            disableTranslation
            style={[styles.sheetTitleText, { color: colors.onSurface }]}
          >
            {i18n.t(
              translateKey(en.equb.reconciliationandclosetsx.recordPayout),
            )}
          </Text>
          <Text
            disableTranslation
            style={[styles.sheetSubtitle, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(translateKey(en.equb.payouts.amountCollectedNotPaidOut), {
              amount: formatMoney(String(unpaid), detail.currency),
            })}
          </Text>
        </View>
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
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20, paddingBottom: 24 },
      },
    });
  }

  function openSellForm(initialValues?: SellTurnValues) {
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
          initialValues={initialValues}
          onReopen={openSellForm}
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
  const showRequestCodes =
    showSignatureSection && !detail.finished && !fullySigned;
  const showPayActions = showSignatureSection && !detail.finished && canManage;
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
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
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
          <PaymentRow
            label={i18n.t(translateKey(en.common.amount))}
            value={formatMoney(disbursement.amount, detail.currency)}
          />
          <PaymentRow
            label={i18n.t(translateKey(en.edir.contributions.datePaid))}
            value={formatPaidDate(disbursement.paidAt)}
          />
          <PaymentRow
            label={i18n.t(translateKey(en.edir.contributions.paymentMethod))}
            value={i18n.t(
              translateKey(payoutMethodLabel(disbursement.paymentMethod)),
            )}
          />
          {disbursement.reference ? (
            <PaymentRow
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
            <PaymentRow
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
        title={`${i18n.t(translateKey(en.equb.payout.payout, "equb.payout.payout"))} - ${i18n.t(translateKey(en.equb.payouts.round))} ${detail.period}`}
        onBackPress={onBack}
        showBackIcon
      />
      <ScrollView
        contentContainerStyle={{ padding: 12, paddingBottom: 20, gap: 8 }}
        showsVerticalScrollIndicator={false}
      >
        <PayoutSummary detail={detail} />

        {allowKeepOrSell ? (
          <View
            style={[
              styles.callout,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <View style={styles.calloutHeading}>
              <IconTile icon={Repeat} tone="primary" size={38} />
              <Text
                disableTranslation
                style={{
                  flex: 1,
                  color: colors.onSurface,
                  fontFamily: "PlusJakartaSansSemiBold",
                  fontSize: scale(12),
                }}
              >
                {translateKey(en.equb.payouts.doYouWantToSellThisTurn)}
              </Text>
            </View>
            <View style={styles.buttonRow}>
              <Button
                title={translateKey(en.equb.payouts.sellTurn)}
                onPress={() => openSellForm()}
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
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <View style={styles.sectionHeading}>
              <Text
                disableTranslation
                style={[styles.sectionTitle, { color: colors.onSurface }]}
              >
                {translateKey(
                  en.equb.payouts.signatures,
                  "equb.payouts.signatures",
                )}
              </Text>
              <Pill
                tone={fullySigned ? "success" : "warning"}
                label={`${detail.signatures.filter((slot) => slot.signed).length}/${detail.signatures.filter((slot) => slot.assigned).length}`}
              />
            </View>
            <PayoutSignatures
              signatures={detail.signatures}
              finished={detail.finished}
              busy={busy}
              codes={codes}
              onSign={sign}
            />
          </View>
        ) : null}

        {!detail.finished ? paymentDetails : null}

        {showSignatureSection &&
        fullySigned &&
        available <= 0 &&
        !detail.finished ? (
          <Banner
            message={translateKey(
              en.equb.payouts
                .everythingCollectedHasBeenPaidOutMoreCanBeHandedOverAsLateSavingsArrive,
            )}
          />
        ) : null}

        {detail.finished ? (
          <Banner
            tone="success"
            message={translateKey(en.equb.payouts.payoutFinished)}
          />
        ) : null}
        {detail.finished ? paymentDetails : null}
      </ScrollView>
      {showRequestCodes || showPayActions ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          {showRequestCodes ? (
            <Button
              title={codes ? "Reissue codes" : "Request codes"}
              onPress={() => void requestCodes()}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
              disabled={busy}
              style={styles.actionButton}
            />
          ) : null}
          {showPayActions ? (
            <Button
              title={paid > 0 ? "Add payment" : "Pay the winner"}
              onPress={openDisbursementForm}
              disabled={busy || !fullySigned || available <= 0}
              style={styles.actionButton}
            />
          ) : null}
          {showPayActions && paid > 0 ? (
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
    </KeyboardAvoidingView>
  );
}

// Label on the left, value on the right.
function PaymentRow({
  label,
  value,
  rightAccessory,
}: {
  label: string;
  value: string;
  rightAccessory?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.paymentRow}>
      <Text
        disableTranslation
        style={[styles.paymentLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <View style={styles.paymentValueWrap}>
        <Text
          disableTranslation
          style={[styles.paymentValue, { color: colors.onSurface }]}
        >
          {value}
        </Text>
        {rightAccessory}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheetTitle: { gap: 4 },
  sheetTitleText: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  sheetSubtitle: { fontSize: scale(11.5) },
  section: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  sectionTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  calloutHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  callout: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    gap: 10,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 8,
  },
  footer: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actionButton: {
    flex: 1,
    marginBottom: 0,
  },
  payment: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 6,
    gap: 0,
  },
  paymentEvidence: { paddingTop: 6 },
  paymentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 4,
  },
  paymentLabel: { fontSize: scale(11) },
  paymentValueWrap: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
  },
  paymentValue: {
    flexShrink: 1,
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "right",
  },
  copyReferenceButton: {
    padding: 6,
  },
});
