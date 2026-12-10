import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { InfoRow } from "@/src/components/common/workspace-components";
import { Index as Header } from "@/src/components/common/header";
import { SegmentedButtons } from "@/src/components/common/segmented-buttons";
import { Text } from "@/src/components/ui/text";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import { StatusIndicator } from "../../common/status";
import { getEqubRoundMemberStatus } from "../../../../../../packages/contracts/src/equb/index";
import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { Key, useState } from "react";
import { ChevronRight } from "lucide-react-native";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import type {
  EqubCollectionCellDetail,
  EqubRoundGroup,
  EqubRoundMemberRow,
  EqubSavingPenalty,
  EqubSavingPayment,
} from "../../../../../../packages/contracts/src/equb";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { WaiveSavingPenaltySchema } from "../../../../../../packages/validation/src/equb";
import { CollectionPaymentForm } from "./collection-payment-form";
import { CollectionPenaltyForm } from "./collection-penalty-form";
import { workspacePath } from "../workspace-data";
import {
  formatMoney,
  formatStatus,
  LoadingWorkspace,
  styles,
  WorkspaceMessage,
} from "./../workspace-shared";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type EntryForm = "payment" | "penalty" | null;
type EvidencePreview = {
  mediaType: string;
  uri?: string;
} | null;

function PenaltyDetailsSheet({
  penalty,
  currency,
  onOpenAttachment,
}: {
  penalty: EqubSavingPenalty;
  currency: string;
  onOpenAttachment: (fileId: string, paymentId: string) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [previewingPaymentId, setPreviewingPaymentId] = useState<string | null>(
    null,
  );
  const payments =
    (penalty as EqubSavingPenalty & { payments?: EqubSavingPayment[] })
      .payments ?? [];
  const penaltyCurrency = penalty.currency || currency;
  async function openAttachment(fileId: string, paymentId: string) {
    setPreviewingPaymentId(paymentId);
    try {
      await onOpenAttachment(fileId, paymentId);
    } finally {
      setPreviewingPaymentId(null);
    }
  }

  const paymentDetails = payments.map(
    (payment: EqubSavingPayment, index: number) => {
      const evidenceFileId = payment.evidenceFileId;
      const isPreviewing = previewingPaymentId === payment.paymentId;

      return (
        <View
          key={`${payment.paymentId}:${payment.source ?? "SAVING"}:${payment.targetRoundNo ?? ""}`}
          style={[
            componentStyles.penaltyPayment,
            { borderTopColor: colors.outlineVariant },
          ]}
        >
          <Text
            disableTranslation
            style={[styles.body, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.equb.paymentValue), { value0: index + 1 })}
          </Text>
          <InfoRow
            label={translateKey(en.common.amount, "common.amount")}
            value={formatMoney(
              payment.amount,
              payment.currency || penaltyCurrency,
            )}
          />
          <InfoRow
            label={translateKey(en.edir.contributions.paymentStatus)}
            value={formatStatus(payment.status)}
          />
          <InfoRow
            label={translateKey(en.equb.collection.paymentDate)}
            value={payment.paidAt.slice(0, 10)}
          />
          <InfoRow
            label={translateKey(en.edir.contributions.paymentMethod)}
            value={paymentMethodLabel(payment.paymentMethod)}
          />
          {payment.externalReference ? (
            <InfoRow
              label={translateKey(
                en.edir.financialregister.transactionReference,
              )}
              value={payment.externalReference}
            />
          ) : null}
          {evidenceFileId ? (
            <Button
              title={
                isPreviewing
                  ? i18n.t(translateKey(en.equb.collection.openingAttachment))
                  : i18n.t(translateKey(en.equb.collection.openAttachment))
              }
              onPress={() =>
                void openAttachment(evidenceFileId, payment.paymentId)
              }
              loading={isPreviewing}
              disabled={previewingPaymentId !== null}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
              style={{ marginBottom: 0 }}
              contentStyle={{ height: 42 }}
            />
          ) : null}
        </View>
      );
    },
  );

  return (
    <View style={{ gap: 14, paddingVertical: 8 }}>
      <View style={{ gap: 6 }}>
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.collection.penaltyReason)}
        </Text>
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          {penalty.reason}
        </Text>
      </View>
      <View style={{ gap: 6 }}>
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.collection.paymentDetails2)}
        </Text>
        <InfoRow
          label={translateKey(en.equb.setup.penaltyAmount)}
          value={formatMoney(penalty.amount, penaltyCurrency)}
        />
        <InfoRow
          label={translateKey(en.edir.contributions.paymentStatus)}
          value={formatStatus(penalty.status)}
        />
        <InfoRow
          label={translateKey(en.equb.collection.totalPaid)}
          value={formatMoney(penalty.paidAmount, penaltyCurrency)}
        />
        {Number(penalty.outstandingAmount) > 0 ? (
          <InfoRow
            label={translateKey(
              en.equb.collection.outstanding,
              "equb.collection.outstanding",
            )}
            value={formatMoney(penalty.outstandingAmount, penaltyCurrency)}
          />
        ) : null}
        {paymentDetails}
        {!payments.length && penalty.paidAt ? (
          <InfoRow
            label={translateKey(en.equb.collection.paymentDate)}
            value={penalty.paidAt.slice(0, 10)}
          />
        ) : null}
      </View>
    </View>
  );
}

function bytesToBase64(bytes: Uint8Array) {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let encoded = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const hasSecondByte = index + 1 < bytes.length;
    const hasThirdByte = index + 2 < bytes.length;
    const chunk =
      ((bytes[index] ?? 0) << 16) |
      ((hasSecondByte ? (bytes[index + 1] ?? 0) : 0) << 8) |
      (hasThirdByte ? (bytes[index + 2] ?? 0) : 0);
    encoded +=
      alphabet.charAt((chunk >> 18) & 63) +
      alphabet.charAt((chunk >> 12) & 63) +
      (hasSecondByte ? alphabet.charAt((chunk >> 6) & 63) : "=") +
      (hasThirdByte ? alphabet.charAt(chunk & 63) : "=");
  }
  return encoded;
}

function paymentMethodLabel(method: string) {
  return method
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function PenaltyWaiverSheet({
  tenantId,
  workspaceId,
  cycleId,
  penalty,
  currency,
  onCancel,
  onSaved,
}: {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  penalty: EqubSavingPenalty;
  currency: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function confirmWaiver() {
    const parsed = WaiveSavingPenaltySchema.safeParse({ reason });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          "Enter a reason for waiving this penalty.",
      );
      return;
    }

    setSaving(true);
    setError("");
    try {
      await apiRequest(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/penalties/${encodeURIComponent(penalty.savingPenaltyId)}/waive`,
        { method: "PUT", data: parsed.data },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["equb-collection", tenantId, workspaceId, cycleId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["equb-collection-member", tenantId, workspaceId, cycleId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.collection.penaltyWaived),
      });
      onSaved();
    } catch (submitError) {
      setError(
        getErrorMessage(
          submitError,
          translateKey(en.equb.collection.couldNotWaiveThisPenalty),
        ),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 12, paddingHorizontal: 10, paddingBottom: 8 }}>
      <Text
        disableTranslation
        style={{ color: colors.onSurfaceVariant, lineHeight: 20 }}
      >
        {i18n.t(translateKey(en.equb.waiveValuePenaltyForValue), {
          value0: formatMoney(penalty.amount, penalty.currency || currency),
          value1: penalty.reason,
        })}
      </Text>
      <TextArea
        label={translateKey(en.equb.collection.reasonForWaiving)}
        mode={textInputMode.OUTLINE}
        bottomSheetInput
        value={reason}
        onChangeText={(value) => {
          setReason(value);
          setError("");
        }}
        maxLength={500}
        numberOfLines={4}
        error={Boolean(error)}
        errorMessage={error}
      />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button
          title={translateKey(en.common.cancel, "common.cancel")}
          onPress={onCancel}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.onSurface}
          disabled={saving}
          style={{ flex: 1, marginBottom: 0 }}
          contentStyle={{ height: 46 }}
        />
        <Button
          title={translateKey(en.equb.collection.confirmWaiver)}
          onPress={() => void confirmWaiver()}
          loading={saving}
          disabled={saving}
          style={{ flex: 1, marginBottom: 0 }}
          contentStyle={{ height: 46 }}
        />
      </View>
    </View>
  );
}

function ReviewRequestSheet({
  approved,
  onCancel,
  onConfirm,
}: {
  approved: boolean;
  onCancel: () => void;
  onConfirm: (note: string) => Promise<boolean>;
}) {
  const { colors } = useTheme();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function confirm() {
    const trimmedNote = note.trim();
    if (!approved && !trimmedNote) {
      setError(
        translateKey(en.equb.collection.enterAReasonForRejectingPayment),
      );
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (await onConfirm(trimmedNote)) onCancel();
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: 12, paddingHorizontal: 10, paddingBottom: 8 }}>
      <Text
        disableTranslation
        style={{ color: colors.onSurfaceVariant, lineHeight: 20 }}
      >
        {translateKey(
          approved
            ? en.equb.collection.confirmApprovePaymentDescription
            : en.equb.collection.confirmRejectPaymentDescription,
        )}
      </Text>
      <TextArea
        label={translateKey(
          approved
            ? en.equb.collection.noteForMember
            : en.equb.collection.reasonForRejection,
        )}
        mode={textInputMode.OUTLINE}
        bottomSheetInput
        value={note}
        onChangeText={(value) => {
          setNote(value);
          setError("");
        }}
        maxLength={500}
        numberOfLines={3}
        error={Boolean(error)}
        errorMessage={error}
      />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button
          title={translateKey(en.common.cancel, "common.cancel")}
          onPress={onCancel}
          mode={buttonMode.OUTLINE}
          tranparent
          textColor={colors.onSurface}
          disabled={saving}
          style={{ flex: 1, marginBottom: 0 }}
          contentStyle={{ height: 46 }}
        />
        <Button
          title={translateKey(
            approved
              ? en.equb.collection.approveAndRecord
              : en.equb.collection.rejectPaymentRequest,
          )}
          onPress={() => void confirm()}
          loading={saving}
          disabled={saving}
          style={{ flex: 1, marginBottom: 0 }}
          contentStyle={{ height: 46 }}
        />
      </View>
    </View>
  );
}

type CollectionMemberTab = "collection" | "penalty";

export function CollectionMemberDetails({
  tenantId,
  workspaceId,
  cycleId,
  round,
  member,
  rounds,
  maxRounds,
  currency,
  paymentMethods,
  canRecord,
  isMemberSelf = false,
  onBack,
}: {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  round: EqubRoundGroup;
  member: EqubRoundMemberRow;
  rounds: EqubRoundGroup[];
  maxRounds: number;
  currency: string;
  paymentMethods: string[];
  canRecord: boolean;
  isMemberSelf?: boolean;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [entryForm, setEntryForm] = useState<EntryForm>(null);
  const [activeTab, setActiveTab] = useState<CollectionMemberTab>("collection");
  const [reviewingRequest, setReviewingRequest] = useState<{
    requestId: string;
    approved: boolean;
  } | null>(null);
  const [evidencePreview, setEvidencePreview] = useState<EvidencePreview>(null);
  const [previewingEvidenceId, setPreviewingEvidenceId] = useState<
    string | null
  >(null);
  const detailsQuery = useQuery({
    queryKey: [
      "equb-collection-member",
      tenantId,
      workspaceId,
      cycleId,
      round.roundNo,
      member.userId,
    ],
    queryFn: () =>
      Promise.all(
        member.obligationIds.map((obligationId) =>
          apiRequest<EqubCollectionCellDetail>(
            `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/obligations/${encodeURIComponent(obligationId)}`,
          ),
        ),
      ),
    enabled: member.obligationIds.length > 0,
    retry: false,
  });
  const details = detailsQuery.data ?? [];
  const pendingRequests = member.hasPendingRequest
    ? [
        ...new Map(
          details
            .flatMap((detail) => detail.pendingRequests)
            .filter((request) => request.status === "PENDING")
            .map((request) => [request.requestId, request]),
        ).values(),
      ]
    : [];
  const expectedAmount = details.reduce(
    (total, detail) => total + Number(detail.expectedAmount),
    0,
  );
  const paidAmount = details.reduce(
    (total, detail) => total + Number(detail.receivedAmount),
    0,
  );
  const outstandingAmount = details.reduce(
    (total, detail) => total + Number(detail.outstandingAmount),
    0,
  );
  const additionalAmount = details.reduce(
    (total, detail) => total + Number(detail.additionalAmount || 0),
    0,
  );
  const additionalOutstandingAmount = details.reduce(
    (total, detail) => total + Number(detail.additionalOutstanding || 0),
    0,
  );
  const additionalPaidAmount = Math.max(
    0,
    additionalAmount - additionalOutstandingAmount,
  );
  const penalties = [
    ...new Map(
      details
        .flatMap((detail) => detail.penalties)
        .map((penalty) => [penalty.savingPenaltyId, penalty]),
    ).values(),
  ];
  const penaltyPaidAmount = penalties.reduce(
    (total, penalty) => total + Number(penalty.paidAmount),
    0,
  );
  const penaltyOutstandingAmount = penalties.reduce(
    (total, penalty) => total + Number(penalty.outstandingAmount),
    0,
  );
  const memberStatus = getEqubRoundMemberStatus(member);
  const totalPaidAmount = paidAmount + additionalPaidAmount + penaltyPaidAmount;
  const totalOutstandingAmount =
    outstandingAmount + additionalOutstandingAmount + penaltyOutstandingAmount;
  const paymentMap = new Map<
    string,
    EqubSavingPayment & { positions: number[] }
  >();
  for (const detail of details) {
    for (const payment of detail.payments) {
      const key = `${payment.paymentId}:${payment.source ?? "SAVING"}:${payment.targetRoundNo ?? ""}`;
      const existing = paymentMap.get(key);
      if (existing) {
        existing.amount = String(
          Number(existing.amount) + Number(payment.amount),
        );
        if (!existing.positions.includes(detail.participationNo)) {
          existing.positions.push(detail.participationNo);
        }
      } else {
        paymentMap.set(key, {
          ...payment,
          positions: [detail.participationNo],
        });
      }
    }
  }
  const paidPayments = Array.from(paymentMap.values()).map((payment) => ({
    ...payment,
    positions: payment.positions.sort((a, b) => a - b),
  }));

  async function reviewRequest(
    requestId: string,
    approved: boolean,
    reviewNote: string,
  ) {
    setReviewingRequest({ requestId, approved });
    try {
      await apiRequest(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/requests/${encodeURIComponent(requestId)}`,
        {
          method: "PUT",
          data: { approved, ...(reviewNote ? { reviewNote } : {}) },
        },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["equb-collection", tenantId, workspaceId, cycleId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["equb-collection-member", tenantId, workspaceId, cycleId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: approved
          ? translateKey(en.equb.collection.paymentApprovedAndRecorded)
          : translateKey(en.equb.collection.paymentRequestRejected),
      });
      return true;
    } catch (error) {
      Toast.show({
        type: "error",
        text1: approved
          ? translateKey(en.equb.collection.couldNotApprovePayment)
          : translateKey(en.equb.collection.couldNotRejectPayment),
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
      setReviewingRequest(null);
    }
  }

  function openReview(requestId: string, approved: boolean) {
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {translateKey(
            approved
              ? en.equb.collection.approvePayment
              : en.equb.collection.rejectPaymentRequest,
          )}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      keyboardBehavior: "extend",
      children: (
        <ReviewRequestSheet
          approved={approved}
          onCancel={closeBottomSheet}
          onConfirm={(note) => reviewRequest(requestId, approved, note)}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  }

  function openWaiver(penalty: EqubSavingPenalty) {
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {translateKey(en.equb.collection.waivePenalty)}
        </Text>
      ),
      snapPoints: "auto",
      fitToContents: true,
      keyboardBehavior: "extend",
      children: (
        <PenaltyWaiverSheet
          tenantId={tenantId}
          workspaceId={workspaceId}
          cycleId={cycleId}
          penalty={penalty}
          currency={currency}
          onCancel={closeBottomSheet}
          onSaved={closeBottomSheet}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  }

  function openPenaltyDetails(penalty: EqubSavingPenalty) {
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {translateKey(en.equb.collection.penaltyDetails)}
        </Text>
      ),
      fitToContents: true,
      showCloseIcon: true,
      snapPoints: "auto",
      children: (
        <PenaltyDetailsSheet
          penalty={penalty}
          currency={currency}
          onOpenAttachment={(fileId, paymentId) =>
            previewEvidence(fileId, paymentId)
          }
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: {
          paddingHorizontal: 25,
          paddingTop: 4,
          paddingBottom: 12,
        },
      },
    });
  }

  async function previewEvidence(
    evidenceFileId: string | null | undefined,
    previewId: string,
  ) {
    if (!evidenceFileId) return;
    setPreviewingEvidenceId(previewId);
    try {
      const file = await apiRequest<Blob>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(evidenceFileId)}`,
        { responseType: "blob" },
      );
      const mediaType = file.type.split(";")[0];
      if (mediaType !== "application/pdf" && !mediaType.startsWith("image/")) {
        throw new Error(
          translateKey(
            en.edir.contributions.thisEvidenceFileTypeCannotBePreviewed,
          ),
        );
      }
      if (mediaType === "application/pdf") {
        setEvidencePreview({ mediaType });
      } else {
        const bytes = new Uint8Array(await file.arrayBuffer());
        setEvidencePreview({
          mediaType,
          uri: `data:${mediaType};base64,${bytesToBase64(bytes)}`,
        });
      }
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.contributions.couldNotPreviewEvidence),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setPreviewingEvidenceId(null);
    }
  }

  const handleBack = () => {
    if (entryForm) {
      setEntryForm(null);
      return;
    }
    onBack();
  };

  return (
    <View
      style={[componentStyles.screen, { backgroundColor: colors.background }]}
    >
      <Modal
        visible={Boolean(evidencePreview)}
        transparent
        animationType="fade"
        onRequestClose={() => setEvidencePreview(null)}
      >
        <View
          style={[
            componentStyles.previewBackdrop,
            { backgroundColor: colors.scrim },
          ]}
        >
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(
              en.edir.contributions.closeEvidencePreview,
            )}
            onPress={() => setEvidencePreview(null)}
            style={componentStyles.previewClose}
          >
            <Text disableTranslation style={{ color: colors.onPrimary }}>
              {translateKey(en.common.close, "common.close")}
            </Text>
          </TouchableOpacity>
          {evidencePreview?.uri ? (
            <Image
              source={{ uri: evidencePreview.uri }}
              contentFit="contain"
              style={componentStyles.previewImage}
            />
          ) : evidencePreview?.mediaType === "application/pdf" ? (
            <Text
              disableTranslation
              style={{ color: colors.onPrimary, textAlign: "center" }}
            >
              {translateKey(
                en.edir.contributions.pdfPreviewIsNotAvailableInTheAppYet,
              )}
            </Text>
          ) : null}
        </View>
      </Modal>
      <Header
        title={
          entryForm
            ? entryForm === "payment"
              ? translateKey(en.equb.collection.addPayment)
              : translateKey(en.equb.collection.addPenalty)
            : member.personName ||
              translateKey(en.equb.reconciliationandclosetsx.memberDetails)
        }
        onBackPress={handleBack}
        animateBackIcon={false}
      />
      {detailsQuery.isLoading ? (
        <LoadingWorkspace />
      ) : detailsQuery.error ? (
        <WorkspaceMessage
          title={translateKey(en.equb.collection.memberDetailsUnavailable)}
          description={translateKey(
            en.equb.collection
              .weCouldNotLoadThisMembersRoundDetailsCheckYourConnectionAndTryAgain,
          )}
          action={
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => void detailsQuery.refetch()}
              loading={detailsQuery.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          }
        />
      ) : entryForm === "payment" ? (
        <CollectionPaymentForm
          tenantId={tenantId}
          workspaceId={workspaceId}
          cycleId={cycleId}
          member={member}
          details={details}
          methods={paymentMethods}
          round={round}
          rounds={rounds}
          maxRounds={maxRounds}
          isMemberSelf={isMemberSelf}
          pendingRequests={pendingRequests}
          onCancel={() => setEntryForm(null)}
          onSaved={() => setEntryForm(null)}
        />
      ) : entryForm === "penalty" ? (
        <CollectionPenaltyForm
          tenantId={tenantId}
          workspaceId={workspaceId}
          cycleId={cycleId}
          member={member}
          suggestedPenalty={
            details.find((detail) => detail.suggestedPenalty)?.suggestedPenalty
          }
          onCancel={() => setEntryForm(null)}
          onSaved={() => setEntryForm(null)}
        />
      ) : (
        <>
          <View style={componentStyles.tabBar}>
            <SegmentedButtons<CollectionMemberTab>
              buttons={[
                {
                  value: "collection",
                  label: i18n.t(
                    translateKey(en.equb.collection.collectionPayment),
                  ),
                },
                {
                  value: "penalty",
                  label: i18n.t(translateKey(en.equb.collection.penalty)),
                },
              ]}
              value={activeTab}
              onValueChange={setActiveTab}
            />
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            {activeTab === "collection" ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.outline,
                  },
                ]}
              >
                <View style={componentStyles.summaryHeading}>
                  <View style={componentStyles.summaryCopy}>
                    <Text
                      disableTranslation
                      style={[styles.cardTitle, { color: colors.onSurface }]}
                    >
                      {translateKey(en.equb.collection.roundSummary)}
                    </Text>
                    <Text
                      disableTranslation
                      style={[styles.body, { color: colors.onSurfaceVariant }]}
                    >
                      {i18n.t(translateKey(en.equb.valuePositionValueValue), {
                        value0: round.label,
                        value1: member.positions.length === 1 ? "" : "s",
                        value2: member.positions.join(", "),
                      })}
                    </Text>
                    {member.coMemberNames.length ? (
                      <Text
                        disableTranslation
                        style={[
                          styles.body,
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {`Shared with ${member.coMemberNames.join(", ")}`}
                      </Text>
                    ) : null}
                  </View>
                  <StatusIndicator
                    status={
                      memberStatus.status === "IN_REVIEW"
                        ? "In review"
                        : memberStatus.status === "PAID"
                          ? translateKey(en.edir.contributions.paid3)
                          : translateKey(en.common.unpaid, "common.unpaid")
                    }
                  />
                </View>
                {memberStatus.note ? (
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.statusNote,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {formatStatus(memberStatus.note)}
                  </Text>
                ) : null}
                <InfoRow
                  label={translateKey(en.equb.members.expectedContribution)}
                  value={formatMoney(String(expectedAmount), currency)}
                />
                {additionalAmount > 0 ? (
                  <InfoRow
                    label={translateKey(en.equb.collection.additionalSaving)}
                    value={formatMoney(String(additionalAmount), currency)}
                  />
                ) : null}
                <InfoRow
                  label={translateKey(en.equb.collection.totalAmountPaid)}
                  value={formatMoney(String(totalPaidAmount), currency)}
                />
                <InfoRow
                  label={translateKey(en.equb.collection.outstandingAmount)}
                  value={formatMoney(String(totalOutstandingAmount), currency)}
                />
                {penaltyOutstandingAmount > 0 ? (
                  <InfoRow
                    label={translateKey(en.equb.collection.penaltyOutstanding)}
                    value={formatMoney(
                      String(penaltyOutstandingAmount),
                      currency,
                    )}
                  />
                ) : null}
                {paidPayments.length > 0 ||
                (member.futureRoundPayments?.length ?? 0) > 0 ? (
                  <View style={componentStyles.paymentDetails}>
                    <Text
                      disableTranslation
                      style={[styles.cardTitle, { color: colors.onSurface }]}
                    >
                      {translateKey(en.equb.collection.paymentDetails)}
                    </Text>
                    {paidPayments.map((payment, index) => (
                      <View
                        key={payment.paymentId}
                        style={[
                          componentStyles.paymentEntry,
                          { borderTopColor: colors.outlineVariant },
                        ]}
                      >
                        <InfoRow
                          label={
                            paidPayments.length > 1
                              ? `Amount ${index + 1}`
                              : "Amount"
                          }
                          value={formatMoney(
                            payment.amount,
                            payment.currency || currency,
                          )}
                        />
                        {payment.paidAt ? (
                          <InfoRow
                            label={translateKey(en.equb.collection.paymentDate)}
                            value={payment.paidAt.slice(0, 10)}
                          />
                        ) : null}
                        {payment.paymentMethod ? (
                          <InfoRow
                            label={translateKey(
                              en.edir.contributions.paymentMethod,
                            )}
                            value={paymentMethodLabel(payment.paymentMethod)}
                          />
                        ) : null}
                        {payment.status ? (
                          <InfoRow
                            label={translateKey(
                              en.edir.contributions.paymentStatus,
                            )}
                            value={formatStatus(payment.status)}
                          />
                        ) : null}
                        {payment.source && payment.source !== "SAVING" ? (
                          <InfoRow
                            label={translateKey(en.equb.collection.paymentType)}
                            value={translateKey(
                              payment.source === "ADDITIONAL_SAVING"
                                ? en.equb.collection.additionalSaving
                                : en.equb.collection.futureRoundPayment,
                            )}
                          />
                        ) : null}
                        {payment.positions.length ? (
                          <InfoRow
                            label={translateKey(en.common.position)}
                            value={payment.positions.join(", ")}
                          />
                        ) : null}
                        {payment.targetRoundNo ? (
                          <InfoRow
                            label={translateKey(en.equb.collection.targetRound)}
                            value={String(payment.targetRoundNo)}
                          />
                        ) : null}
                        {payment.externalReference ? (
                          <InfoRow
                            label={translateKey(
                              en.edir.financialregister.transactionReference,
                            )}
                            value={payment.externalReference}
                          />
                        ) : null}
                        {payment.payerName ? (
                          <InfoRow
                            label={translateKey(en.equb.collection.paidBy)}
                            value={payment.payerName}
                          />
                        ) : null}
                        {payment.recordedByName ? (
                          <InfoRow
                            label={translateKey(en.equb.collection.recordedBy)}
                            value={payment.recordedByName}
                          />
                        ) : null}
                        {payment.evidenceFileId ? (
                          <Button
                            title={translateKey(
                              en.equb.collection.previewPaymentEvidence,
                            )}
                            onPress={() =>
                              void previewEvidence(
                                payment.evidenceFileId,
                                payment.paymentId,
                              )
                            }
                            loading={previewingEvidenceId === payment.paymentId}
                            disabled={previewingEvidenceId !== null}
                            mode={buttonMode.OUTLINE}
                            tranparent
                            textColor={colors.primary}
                          />
                        ) : null}
                      </View>
                    ))}
                    {member.futureRoundPayments?.map((payment) => (
                      <InfoRow
                        key={`future-${payment.roundNo}`}
                        label={i18n.t(
                          translateKey(
                            en.equb.collection.futureRoundPaymentValue,
                          ),
                          { round: payment.roundNo },
                        )}
                        value={formatMoney(
                          payment.amount,
                          member.currency || currency,
                        )}
                      />
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
            {activeTab === "penalty" && penalties.length ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.outline,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.cardTitle, { color: colors.onSurface }]}
                >
                  {translateKey(en.common.penalties)}
                </Text>
                {penalties.map((penalty) => (
                  <View key={penalty.savingPenaltyId}>
                    <TouchableOpacity
                      accessibilityRole="button"
                      accessibilityLabel={i18n.t(
                        translateKey(en.equb.viewPaymentDetailsForValue),
                        { value0: penalty.reason },
                      )}
                      onPress={() => openPenaltyDetails(penalty)}
                      style={[
                        componentStyles.penaltyRow,
                        { borderTopColor: colors.outlineVariant },
                      ]}
                    >
                      <View style={componentStyles.penaltyDetails}>
                        <Text
                          disableTranslation
                          style={[styles.body, { color: colors.onSurface }]}
                        >
                          {penalty.reason}
                        </Text>
                        <Text
                          disableTranslation
                          style={[
                            styles.body,
                            {
                              color: colors.onSurfaceVariant,
                              fontSize: scale(11),
                            },
                          ]}
                        >
                          {i18n.t(translateKey(en.equb.valueValue), {
                            value0: formatMoney(
                              penalty.amount,
                              penalty.currency || currency,
                            ),
                            value1: formatStatus(penalty.status),
                          })}
                        </Text>
                      </View>
                      <ChevronRight size={18} color={colors.onSurfaceVariant} />
                    </TouchableOpacity>
                    {canRecord &&
                    penalty.status !== "WAIVED" &&
                    Number(penalty.paidAmount) === 0 ? (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={i18n.t(
                          translateKey(en.equb.waivePenaltyValue),
                          { value0: penalty.reason },
                        )}
                        onPress={() => openWaiver(penalty)}
                        style={[
                          componentStyles.waiveInlineButton,
                          { borderColor: colors.outline },
                        ]}
                      >
                        <Text
                          disableTranslation
                          style={{
                            color: colors.primary,
                            fontFamily: "PlusJakartaSansSemiBold",
                            fontSize: scale(11),
                          }}
                        >
                          {translateKey(
                            en.equb.collection.waive,
                            "equb.collection.waive",
                          )}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}
            {activeTab === "penalty" && penalties.length === 0 ? (
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.outline,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.body, { color: colors.onSurfaceVariant }]}
                >
                  {translateKey(
                    en.equb.collection.noPenaltiesHaveBeenRecordedForThisRound,
                  )}
                </Text>
              </View>
            ) : null}
            {activeTab === "collection" &&
              pendingRequests.map((request) => (
                <View
                  key={request.requestId}
                  style={[
                    styles.card,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.outline,
                    },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[styles.cardTitle, { color: colors.onSurface }]}
                  >
                    {translateKey(en.equb.collection.paymentReportedByMember)}
                  </Text>
                  <InfoRow
                    label={translateKey(en.equb.collection.reportedAmount)}
                    value={formatMoney(
                      request.amount,
                      request.currency || currency,
                    )}
                  />
                  <InfoRow
                    label={translateKey(en.edir.contributions.paymentMethod)}
                    value={paymentMethodLabel(request.paymentMethod)}
                  />
                  <InfoRow
                    label={translateKey(en.equb.collection.paymentDate)}
                    value={request.paidAt.slice(0, 10)}
                  />
                  <InfoRow
                    label={translateKey(
                      en.edir.financialregister.transactionReference,
                    )}
                    value={request.externalReference || "—"}
                  />
                  {request.memberNote ? (
                    <InfoRow
                      label={translateKey(en.edir.contributions.memberNote)}
                      value={request.memberNote}
                    />
                  ) : null}
                  <View style={componentStyles.evidenceRow}>
                    <Text
                      disableTranslation
                      style={[styles.body, { color: colors.onSurfaceVariant }]}
                    >
                      {translateKey(en.common.evidence)}
                    </Text>
                    {request.evidenceFileId ? (
                      <TouchableOpacity
                        accessibilityRole="button"
                        accessibilityLabel={translateKey(
                          en.equb.collection.previewPaymentEvidence,
                        )}
                        onPress={() =>
                          void previewEvidence(
                            request.evidenceFileId,
                            request.requestId,
                          )
                        }
                        disabled={previewingEvidenceId === request.requestId}
                      >
                        <Text
                          disableTranslation
                          style={[styles.body, { color: colors.primary }]}
                        >
                          {previewingEvidenceId === request.requestId
                            ? translateKey(en.equb.collection.loadingPreview)
                            : "Preview"}
                        </Text>
                      </TouchableOpacity>
                    ) : (
                      <Text
                        disableTranslation
                        style={[styles.body, { color: colors.onSurface }]}
                      >
                        {translateKey(en.equb.collection.notAttached)}
                      </Text>
                    )}
                  </View>
                  {canRecord ? (
                    <View style={componentStyles.actions}>
                      <Button
                        title={translateKey(
                          en.equb.collection.approveAndRecord,
                        )}
                        onPress={() => openReview(request.requestId, true)}
                        disabled={Boolean(reviewingRequest)}
                        loading={
                          reviewingRequest?.requestId === request.requestId &&
                          reviewingRequest?.approved === true
                        }
                        style={componentStyles.actionButton}
                      />
                      <Button
                        title={translateKey(en.common.reject, "common.reject")}
                        onPress={() => openReview(request.requestId, false)}
                        disabled={Boolean(reviewingRequest)}
                        loading={
                          reviewingRequest?.requestId === request.requestId &&
                          reviewingRequest?.approved === false
                        }
                        mode={buttonMode.OUTLINE}
                        tranparent
                        textColor={colors.primary}
                        style={componentStyles.actionButton}
                      />
                    </View>
                  ) : null}
                </View>
              ))}
            {canRecord && activeTab === "collection" ? (
              <View style={componentStyles.actions}>
                <Button
                  title={translateKey(en.equb.collection.addPayment2)}
                  onPress={() => setEntryForm("payment")}
                  disabled={
                    outstandingAmount <= 0 &&
                    additionalOutstandingAmount <= 0 &&
                    penaltyOutstandingAmount <= 0
                  }
                  style={componentStyles.actionButton}
                  labelStyle={{
                    textTransform: "none",
                    fontFamily: "PlusJakartaSansMedium",
                    fontSize: scale(13),
                  }}
                />
              </View>
            ) : null}
            {!canRecord &&
            isMemberSelf &&
            activeTab === "collection" &&
            outstandingAmount +
              additionalOutstandingAmount +
              penaltyOutstandingAmount >
              0 ? (
              <View style={componentStyles.actions}>
                <Button
                  title={
                    pendingRequests.length
                      ? translateKey(en.equb.collection.paymentAwaitingReview)
                      : translateKey(en.equb.collection.reportPayment)
                  }
                  onPress={() => setEntryForm("payment")}
                  disabled={pendingRequests.length > 0}
                  style={componentStyles.actionButton}
                />
              </View>
            ) : null}
            {canRecord && activeTab === "penalty" ? (
              <View style={componentStyles.actions}>
                <Button
                  title={translateKey(en.edir.contributions.addPenalty)}
                  onPress={() => setEntryForm("penalty")}
                  mode={buttonMode.OUTLINE}
                  tranparent
                  textColor={colors.primary}
                  style={componentStyles.actionButton}
                  labelStyle={{
                    textTransform: "none",
                    fontFamily: "PlusJakartaSansMedium",
                    fontSize: scale(13),
                  }}
                />
              </View>
            ) : null}
          </ScrollView>
        </>
      )}
    </View>
  );
}

const componentStyles = StyleSheet.create({
  screen: { flex: 1 },
  tabBar: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  summaryHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  summaryCopy: {
    flex: 1,
    gap: 2,
  },
  statusNote: {
    marginTop: -4,
    fontSize: scale(10),
    lineHeight: scale(14),
  },
  paymentDetails: {
    marginTop: 8,
  },
  paymentEntry: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
  },
  penaltyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  penaltyDetails: {
    flex: 1,
    gap: 2,
  },
  penaltyPayment: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    gap: 2,
  },
  waiveInlineButton: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  actions: { gap: 8 },
  actionButton: {
    marginBottom: 0,
  },
  evidenceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  previewBackdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
  previewClose: {
    alignSelf: "flex-end",
    padding: 12,
  },
  previewImage: {
    width: "100%",
    height: "85%",
  },
});
