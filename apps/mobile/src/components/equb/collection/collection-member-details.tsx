import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { InfoRow } from "@/src/components/common/workspace-components";
import { Index as Header } from "@/src/components/common/header";
import { Text } from "@/src/components/ui/text";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import { getEqubRoundMemberStatus } from "../../../../../../packages/contracts/src/equb/index";
import { apiRequest, apiRequestWithResponse } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Key, type ReactNode, useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  Gavel,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  XCircle,
} from "lucide-react-native";
import {
  IconTile,
  Pill,
  ProgressBar,
  statusTone,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import * as Clipboard from "expo-clipboard";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  EvidencePreviewModal,
  type EvidencePreviewFile,
} from "@/src/components/common/evidence-preview-modal";
import type {
  EqubBankAccount,
  EqubCollectionCellDetail,
  EqubRoundGroup,
  EqubRoundMemberRow,
  EqubSavingPenalty,
  EqubSavingPayment,
  EqubSavingRequest,
} from "../../../../../../packages/contracts/src/equb";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { blobToDataUri } from "@/src/utils/blob-to-data-uri";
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

/** Yellow outline for a payment request awaiting review (approved design). */
const PAYMENT_REQUEST_BORDER = "#FCD34D";

type EntryForm = "payment" | null;

function getPenaltyTypeAndDescription(reason: string) {
  const separatorIndex = reason.indexOf(":");
  if (separatorIndex < 0) {
    return {
      type: translateKey(en.common.custom),
      description: reason.trim(),
    };
  }

  return {
    type: reason.slice(0, separatorIndex).trim(),
    description: reason.slice(separatorIndex + 1).trim(),
  };
}

/** Recorded and approved payments read as done (green). */
function paymentStatusTone(status: string): Tone {
  const key = status.toUpperCase();
  if (key === "RECORDED" || key === "CONFIRMED" || key === "APPROVED")
    return "success";
  return statusTone(status);
}

/** Label on the left, value on the right, hairline divider below. */
function DetailRow({
  label,
  value,
  valueColor,
  accessory,
  divider = true,
}: {
  label: string;
  value: string;
  valueColor?: string;
  accessory?: ReactNode;
  divider?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <>
      <View style={componentStyles.detailRow}>
        <Text
          disableTranslation
          style={[
            componentStyles.detailLabel,
            { color: colors.onSurfaceVariant },
          ]}
        >
          {label}
        </Text>
        <View style={componentStyles.detailValueWrap}>
          <Text
            disableTranslation
            style={[
              componentStyles.detailValue,
              { color: valueColor ?? colors.onSurface },
            ]}
          >
            {value}
          </Text>
          {accessory}
        </View>
      </View>
      {divider ? (
        <View
          style={[
            componentStyles.rowDivider,
            { backgroundColor: colors.outlineVariant },
          ]}
        />
      ) : null}
    </>
  );
}

function CopyableInfoRow({
  label,
  value,
  inline = false,
}: {
  label: string;
  value: string | null | undefined;
  inline?: boolean;
}) {
  const { colors } = useTheme();
  const hasValue = Boolean(value);

  async function copyReference() {
    if (!value) return;

    try {
      await Clipboard.setStringAsync(value);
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

  const copyButton = hasValue ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={translateKey(en.common.copyTransactionReference)}
      onPress={() => void copyReference()}
      style={componentStyles.copyInlineButton}
    >
      <Copy size={16} color={colors.primary} />
    </TouchableOpacity>
  ) : undefined;

  if (inline) {
    return (
      <DetailRow label={label} value={value || "—"} accessory={copyButton} />
    );
  }

  return (
    <InfoRow
      label={label}
      value={value || "—"}
      rightAccessory={
        hasValue ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(
              en.common.copyTransactionReference,
            )}
            onPress={() => void copyReference()}
            style={componentStyles.copyReferenceButton}
          >
            <Copy size={17} color={colors.primary} />
          </TouchableOpacity>
        ) : undefined
      }
    />
  );
}

type PenaltyRequest = EqubSavingRequest & {
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
};

function AttachmentRow({
  loading,
  disabled,
  onPress,
}: {
  loading: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={translateKey(
        en.equb.collection.previewPaymentEvidence,
      )}
      onPress={onPress}
      disabled={disabled}
      style={[
        componentStyles.attachment,
        {
          borderColor: colors.outline,
          backgroundColor: colors.secondaryContainer,
        },
      ]}
    >
      <ImageIcon size={18} color={colors.primary} />
      <Text
        disableTranslation
        style={[componentStyles.attachmentText, { color: colors.onSurface }]}
      >
        {loading
          ? i18n.t(translateKey(en.equb.collection.openingAttachment))
          : i18n.t(translateKey(en.equb.collection.openAttachment))}
      </Text>
      <ExternalLink size={16} color={colors.onSurfaceVariant} />
    </TouchableOpacity>
  );
}

function PenaltyDetailsSheet({
  penalty,
  currency,
  onOpenAttachment,
  pendingRequest,
  canReview = false,
  onReview,
}: {
  penalty: EqubSavingPenalty;
  currency: string;
  onOpenAttachment: (fileId: string, paymentId: string) => Promise<void>;
  /** A payment report for this penalty awaiting review. */
  pendingRequest?: EqubSavingRequest;
  /** Show Approve / Reject for the pending report. */
  canReview?: boolean;
  onReview?: (requestId: string, approved: boolean) => void;
}) {
  const { colors } = useTheme();
  const [previewingPaymentId, setPreviewingPaymentId] = useState<string | null>(
    null,
  );
  const payments =
    (penalty as EqubSavingPenalty & { payments?: EqubSavingPayment[] })
      .payments ?? [];
  const paymentRequests =
    (penalty as EqubSavingPenalty & { paymentRequests?: PenaltyRequest[] })
      .paymentRequests ?? [];
  const pending = (pendingRequest ??
    paymentRequests.find((request) => request.status === "PENDING")) as
    PenaltyRequest | undefined;
  // Approved reports carry the transaction reference and evidence of how the
  // penalty was paid, so they stay in the history with rejected ones.
  const pastRequests = paymentRequests.filter(
    (request) => request.requestId !== pending?.requestId,
  );
  const penaltyCurrency = penalty.currency || currency;
  const { type, description } = getPenaltyTypeAndDescription(penalty.reason);
  const outstanding = Number(penalty.outstandingAmount);

  async function openAttachment(fileId: string, paymentId: string) {
    setPreviewingPaymentId(paymentId);
    try {
      await onOpenAttachment(fileId, paymentId);
    } finally {
      setPreviewingPaymentId(null);
    }
  }

  const amountFor = (request: PenaltyRequest) =>
    request.allocations.find(
      (allocation) => allocation.obligationId === penalty.savingPenaltyId,
    )?.amount ?? request.amount;

  const requestRows = (request: PenaltyRequest) => (
    <>
      <DetailRow
        label={translateKey(en.equb.collection.reportedAmount)}
        value={formatMoney(
          amountFor(request),
          request.currency || penaltyCurrency,
        )}
      />
      <DetailRow
        label={translateKey(en.edir.contributions.paymentMethod)}
        value={paymentMethodLabel(request.paymentMethod)}
      />
      <DetailRow
        label={translateKey(en.equb.collection.paymentDate)}
        value={request.paidAt.slice(0, 10)}
      />
      {request.bankAccountName ? (
        <DetailRow
          label={translateKey(en.equb.setup.bankName)}
          value={request.bankAccountName}
        />
      ) : null}
      {request.bankAccountNumber ? (
        <CopyableInfoRow
          inline
          label={translateKey(en.equb.setup.accountNumber)}
          value={request.bankAccountNumber}
        />
      ) : null}
      <CopyableInfoRow
        inline
        label={translateKey(en.edir.financialregister.transactionReference)}
        value={request.externalReference}
      />
      {request.memberNote ? (
        <DetailRow
          label={translateKey(en.edir.contributions.memberNote)}
          value={request.memberNote}
        />
      ) : null}
      {request.reviewNote ? (
        <DetailRow
          label={translateKey(en.equb.collection.paymentReportReviewNote)}
          value={request.reviewNote}
        />
      ) : null}
    </>
  );

  return (
    <View style={componentStyles.sheetBody}>
      <View style={componentStyles.sheetHero}>
        <IconTile icon={Gavel} tone="danger" size={scale(40)} />
        <View style={componentStyles.penaltyTextBlock}>
          <Text
            disableTranslation
            numberOfLines={2}
            style={[componentStyles.penaltyTitle, { color: colors.onSurface }]}
          >
            {type}
          </Text>
          {description ? (
            <Text
              disableTranslation
              numberOfLines={3}
              style={[
                componentStyles.penaltySubtitle,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {description}
            </Text>
          ) : null}
        </View>
        <Pill
          tone={pending ? "warning" : statusTone(penalty.status)}
          label={
            pending
              ? translateKey(en.equb.collection.inReview)
              : formatStatus(penalty.status)
          }
        />
      </View>

      <View
        style={[
          componentStyles.sheetSection,
          { borderColor: colors.outlineVariant },
        ]}
      >
        <DetailRow
          label={translateKey(en.equb.collection.totalPaid)}
          value={formatMoney(penalty.paidAmount, penaltyCurrency)}
        />
        <DetailRow
          label={translateKey(en.equb.collection.outstanding)}
          value={formatMoney(penalty.outstandingAmount, penaltyCurrency)}
          valueColor={outstanding > 0 ? colors.error : undefined}
        />
        <DetailRow
          label={translateKey(en.common.date)}
          value={penalty.createdAt.slice(0, 10)}
          divider={false}
        />
      </View>

      {pending ? (
        <View
          style={[
            componentStyles.sheetSection,
            { borderColor: PAYMENT_REQUEST_BORDER, borderWidth: 1.5 },
          ]}
        >
          <View style={componentStyles.requestHeading}>
            <Text
              disableTranslation
              style={[
                componentStyles.sheetSectionTitle,
                componentStyles.requestTitle,
                { color: colors.onSurface },
              ]}
            >
              {translateKey(en.equb.collection.paymentRequest)}
            </Text>
            <Pill
              tone="warning"
              label={translateKey(en.equb.collection.inReview)}
            />
          </View>
          {requestRows(pending)}
          {pending.evidenceFileId ? (
            <AttachmentRow
              loading={previewingPaymentId === pending.requestId}
              disabled={previewingPaymentId !== null}
              onPress={() =>
                void openAttachment(
                  pending.evidenceFileId as string,
                  pending.requestId,
                )
              }
            />
          ) : (
            <DetailRow
              label={translateKey(en.common.evidence)}
              value={translateKey(en.equb.collection.notAttached)}
              divider={false}
            />
          )}
          {canReview && onReview ? (
            <View style={componentStyles.actionRow}>
              <Button
                title={translateKey(en.common.reject, "common.reject")}
                onPress={() => onReview(pending.requestId, false)}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.error}
                contentStyle={componentStyles.rowButtonContent}
                labelStyle={componentStyles.rowButtonLabel}
                style={{
                  ...componentStyles.penaltyReviewButton,
                  borderColor: colors.errorContainer,
                }}
              />
              <Button
                title={translateKey(en.common.approve, "common.approve")}
                onPress={() => onReview(pending.requestId, true)}
                contentStyle={componentStyles.rowButtonContent}
                labelStyle={componentStyles.rowButtonLabel}
                style={componentStyles.penaltyReviewButton}
              />
            </View>
          ) : null}
        </View>
      ) : null}

      {payments.length || pastRequests.length || penalty.createdByName ? (
        <View
          style={[
            componentStyles.sheetSection,
            { borderColor: colors.outlineVariant },
          ]}
        >
          {penalty.createdByName ? (
            <DetailRow
              label={translateKey(en.equb.collection.recordedBy)}
              value={penalty.createdByName}
              divider={payments.length > 0 || pastRequests.length > 0}
            />
          ) : null}
          {payments.map((payment) => (
            <View
              key={`${payment.paymentId}:${payment.source ?? "SAVING"}:${payment.targetRoundNo ?? ""}`}
              style={componentStyles.sheetHistoryItem}
            >
              <DetailRow
                label={translateKey(en.common.amount, "common.amount")}
                value={formatMoney(
                  payment.amount,
                  payment.currency || penaltyCurrency,
                )}
              />
              <DetailRow
                label={translateKey(en.edir.contributions.paymentMethod)}
                value={paymentMethodLabel(payment.paymentMethod)}
              />
              <DetailRow
                label={translateKey(en.equb.collection.paymentDate)}
                value={payment.paidAt.slice(0, 10)}
              />
              {payment.bankAccountName ? (
                <DetailRow
                  label={translateKey(en.equb.setup.bankName)}
                  value={payment.bankAccountName}
                />
              ) : null}
              {payment.bankAccountNumber ? (
                <CopyableInfoRow
                  inline
                  label={translateKey(en.equb.setup.accountNumber)}
                  value={payment.bankAccountNumber}
                />
              ) : null}
              <CopyableInfoRow
                inline
                label={translateKey(
                  en.edir.financialregister.transactionReference,
                )}
                value={payment.externalReference}
              />
              {payment.evidenceFileId ? (
                <AttachmentRow
                  loading={previewingPaymentId === payment.paymentId}
                  disabled={previewingPaymentId !== null}
                  onPress={() =>
                    void openAttachment(
                      payment.evidenceFileId as string,
                      payment.paymentId,
                    )
                  }
                />
              ) : null}
            </View>
          ))}
          {pastRequests.map((request) => (
            <View
              key={`report:${request.requestId}`}
              style={componentStyles.sheetHistoryItem}
            >
              <View style={componentStyles.requestHeading}>
                <Text
                  disableTranslation
                  style={[
                    componentStyles.penaltySubtitle,
                    componentStyles.requestTitle,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {translateKey(en.equb.collection.paymentRequest)}
                </Text>
                <Pill
                  tone={statusTone(request.status)}
                  label={formatStatus(request.status)}
                />
              </View>
              {requestRows(request)}
              {request.evidenceFileId ? (
                <AttachmentRow
                  loading={previewingPaymentId === request.requestId}
                  disabled={previewingPaymentId !== null}
                  onPress={() =>
                    void openAttachment(
                      request.evidenceFileId as string,
                      request.requestId,
                    )
                  }
                />
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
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
    if (!reason.trim()) {
      setError(
        translateKey(en.equb.collection.enterAReasonForWaivingThisPenalty),
      );
      return;
    }
    const parsed = WaiveSavingPenaltySchema.safeParse({ reason });
    if (!parsed.success) {
      setError(
        translateKey(en.equb.collection.enterAReasonForWaivingThisPenalty),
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

function ReviewRequestDialog({
  visible,
  approved,
  summary = [],
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  approved: boolean;
  /** Label/value pairs describing the request. */
  summary?: [string, string][];
  onCancel: () => void;
  onConfirm: (note: string) => Promise<boolean>;
}) {
  const { colors } = useTheme();
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (visible) {
      setNote("");
      setError("");
    }
  }, [visible, approved]);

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
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!saving) onCancel();
      }}
    >
      <KeyboardAvoidingView
        style={componentStyles.dialogBackdrop}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (!saving) onCancel();
          }}
          accessibilityLabel={translateKey(en.common.cancel, "common.cancel")}
        />
        <View
          style={[componentStyles.dialog, { backgroundColor: colors.surface }]}
        >
          <IconTile
            icon={approved ? CheckCircle2 : XCircle}
            tone={approved ? "success" : "danger"}
            size={scale(50)}
          />
          <View style={{ gap: 4 }}>
            <Text
              disableTranslation
              style={[componentStyles.dialogTitle, { color: colors.onSurface }]}
            >
              {translateKey(
                approved
                  ? en.equb.collection.approvePayment
                  : en.equb.collection.rejectPaymentRequest,
              )}
            </Text>
            <Text
              disableTranslation
              style={[
                componentStyles.dialogText,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {translateKey(
                approved
                  ? en.equb.collection.confirmApprovePaymentDescription
                  : en.equb.collection.confirmRejectPaymentDescription,
              )}
            </Text>
          </View>
          {summary.length ? (
            <View
              style={[
                componentStyles.dialogSummary,
                { backgroundColor: colors.secondaryContainer },
              ]}
            >
              {summary.map(([label, value], index) => (
                <View key={`${label}-${index}`}>
                  {index > 0 ? (
                    <View
                      style={[
                        componentStyles.dialogDivider,
                        { borderColor: colors.outlineVariant },
                      ]}
                    />
                  ) : null}
                  <View style={componentStyles.dialogSummaryRow}>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[
                        componentStyles.dialogText,
                        { flex: 1, color: colors.onSurfaceVariant },
                      ]}
                    >
                      {label}
                    </Text>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[
                        componentStyles.dialogValue,
                        { color: colors.onSurface },
                      ]}
                    >
                      {value}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          <View style={{ gap: 7 }}>
            <Text
              disableTranslation
              style={[componentStyles.dialogLabel, { color: colors.onSurface }]}
            >
              {translateKey(
                approved
                  ? en.equb.collection.noteForMember
                  : en.equb.collection.reasonForRejection,
              )}
            </Text>
            <RNTextInput
              value={note}
              onChangeText={(value) => {
                setNote(value);
                setError("");
              }}
              placeholder={i18n.t(
                translateKey(
                  approved
                    ? en.equb.collection.noteForMemberPlaceholder
                    : en.equb.collection.rejectionReasonPlaceholder,
                ),
              )}
              placeholderTextColor={colors.onSurfaceVariant}
              maxLength={500}
              multiline
              editable={!saving}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={[
                componentStyles.dialogInput,
                {
                  color: colors.onSurface,
                  borderColor: error
                    ? colors.error
                    : focused
                      ? colors.primary
                      : colors.outline,
                  borderWidth: focused || error ? 1.5 : 1,
                },
              ]}
            />
            {error ? (
              <Text
                disableTranslation
                style={[componentStyles.dialogError, { color: colors.error }]}
              >
                {error}
              </Text>
            ) : null}
          </View>
          <View style={componentStyles.actionRow}>
            <Button
              title={translateKey(en.common.cancel, "common.cancel")}
              onPress={onCancel}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
              disabled={saving}
              style={{
                ...componentStyles.dialogButton,
                borderColor: colors.outlineVariant,
              }}
              contentStyle={componentStyles.dialogButtonContent}
              labelStyle={componentStyles.dialogButtonLabel}
            />
            <Button
              title={translateKey(
                approved
                  ? en.equb.collection.approveAndRecord
                  : en.common.reject,
              )}
              onPress={() => void confirm()}
              loading={saving}
              disabled={saving}
              style={{
                ...componentStyles.dialogButton,
                ...(approved ? {} : { backgroundColor: colors.error }),
              }}
              contentStyle={componentStyles.dialogButtonContent}
              labelStyle={componentStyles.dialogButtonLabel}
            />
          </View>
          {approved ? (
            <Text
              disableTranslation
              style={[
                componentStyles.dialogHint,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {translateKey(en.equb.collection.rejectingRequiresAReason)}
            </Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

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
  bankAccounts,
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
  bankAccounts: EqubBankAccount[];
  canRecord: boolean;
  isMemberSelf?: boolean;
  onBack: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const queryClient = useQueryClient();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [entryForm, setEntryForm] = useState<EntryForm>(null);
  const [summaryExpanded, setSummaryExpanded] = useState(true);
  const [penaltiesExpanded, setPenaltiesExpanded] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<{
    requestId: string;
    approved: boolean;
  } | null>(null);
  const [reviewingRequest, setReviewingRequest] = useState<{
    requestId: string;
    approved: boolean;
  } | null>(null);
  const [evidencePreview, setEvidencePreview] =
    useState<EvidencePreviewFile | null>(null);
  const [previewingEvidenceId, setPreviewingEvidenceId] = useState<
    string | null
  >(null);
  const [refreshing, setRefreshing] = useState(false);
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
  const pendingRequests = [
    ...new Map(
      details
        .flatMap((detail) => detail.pendingRequests)
        .filter((request) => request.status === "PENDING")
        .map((request) => [request.requestId, request]),
    ).values(),
  ];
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
  ].sort((left, right) => right.createdAt.localeCompare(left.createdAt));
  const penaltyIds = new Set(
    penalties.map((penalty) => penalty.savingPenaltyId),
  );
  /** A pending request that only settles penalties is reviewed on the penalty row. */
  const isPenaltyOnlyRequest = (request: (typeof pendingRequests)[number]) =>
    request.allocations.length > 0 &&
    request.allocations.every((allocation) =>
      penaltyIds.has(allocation.obligationId),
    ) &&
    !request.futureRoundPayments?.length;
  const collectionRequests = pendingRequests.filter(
    (request) => !isPenaltyOnlyRequest(request),
  );
  /** Waived penalties are hidden from the Penalty details card. */
  const visiblePenalties = penalties.filter(
    (penalty) => penalty.status !== "WAIVED",
  );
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
  const roundOutstanding = outstandingAmount + additionalOutstandingAmount;
  const roundDue = expectedAmount + additionalAmount;
  const summaryPercent =
    roundDue > 0
      ? Math.round(
          (Math.min(roundDue, paidAmount + additionalPaidAmount) / roundDue) *
            100,
        )
      : 0;
  const summaryTone: Tone =
    roundOutstanding <= 0 && roundDue > 0 ? "success" : "primary";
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
    // Shown as a dialog; close any sheet it was opened from.
    closeBottomSheet();
    setReviewTarget({ requestId, approved });
  }

  function openPenaltyForm() {
    openBottomSheet({
      title: (
        <View style={componentStyles.sheetTitle}>
          <Text disableTranslation>
            {translateKey(en.equb.collection.addPenalty)}
          </Text>
          <Text
            disableTranslation
            style={[
              componentStyles.sheetSubtitle,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {translateKey(
              en.equb.collection.selectAPresetOrCustomPenaltyAmount,
            )}
          </Text>
        </View>
      ),
      snapPoints: "auto",
      fitToContents: true,
      keyboardBehavior: "extend",
      children: (
        <CollectionPenaltyForm
          embedded
          existingPenalties={penalties}
          tenantId={tenantId}
          workspaceId={workspaceId}
          cycleId={cycleId}
          member={member}
          suggestedPenalty={
            details.find((detail) => detail.suggestedPenalty)?.suggestedPenalty
          }
          onCancel={closeBottomSheet}
          onSaved={closeBottomSheet}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20 },
      },
    });
  }

  function openWaiver(penalty: EqubSavingPenalty) {
    openBottomSheet({
      title: (
        <Text disableTranslation>
          {i18n.t(translateKey(en.equb.waiveValuePenaltyForValue), {
            value0: formatMoney(penalty.amount, penalty.currency || currency),
            value1:
              getPenaltyTypeAndDescription(penalty.reason).description ||
              getPenaltyTypeAndDescription(penalty.reason).type,
          })}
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
    const pendingPenaltyRequest = pendingRequests.find((request) =>
      request.allocations.some(
        (allocation) => allocation.obligationId === penalty.savingPenaltyId,
      ),
    );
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
          pendingRequest={pendingPenaltyRequest}
          canReview={
            canRecord &&
            Boolean(pendingPenaltyRequest) &&
            isPenaltyOnlyRequest(pendingPenaltyRequest!)
          }
          onReview={(requestId, approved) => openReview(requestId, approved)}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: {
          paddingHorizontal: 20,
          paddingTop: 4,
          paddingBottom: 16,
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
      const response = await apiRequestWithResponse<Blob>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(evidenceFileId)}`,
        { responseType: "blob" },
      );
      const file = response.data;
      const mediaType =
        String(response.headers["content-type"] || file.type || "")
          .split(";")[0]
          ?.trim()
          .toLowerCase() ?? "";
      if (mediaType !== "application/pdf" && !mediaType.startsWith("image/")) {
        throw new Error(
          translateKey(
            en.edir.contributions.thisEvidenceFileTypeCannotBePreviewed,
          ),
        );
      }
      const filename = response.headers["content-disposition"]?.match(
        /filename="?([^";]+)"?/i,
      )?.[1];
      setEvidencePreview({
        mediaType,
        uri: await blobToDataUri(file, mediaType),
        filename: filename || "evidence",
      });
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
      <EvidencePreviewModal
        preview={evidencePreview}
        onClose={() => setEvidencePreview(null)}
      />
      <ReviewRequestDialog
        visible={reviewTarget !== null}
        approved={reviewTarget?.approved ?? true}
        summary={(() => {
          const request = pendingRequests.find(
            (item) => item.requestId === reviewTarget?.requestId,
          );
          if (!request) return [];
          return [
            [
              member.personName ||
                translateKey(en.equb.members.nameUnavailable),
              formatMoney(request.amount, request.currency || currency),
            ],
            [
              paymentMethodLabel(request.paymentMethod),
              request.externalReference || "—",
            ],
          ] as [string, string][];
        })()}
        onCancel={() => setReviewTarget(null)}
        onConfirm={(note) =>
          reviewTarget
            ? reviewRequest(reviewTarget.requestId, reviewTarget.approved, note)
            : Promise.resolve(false)
        }
      />
      <Header
        title={
          entryForm ? (
            translateKey(en.equb.collection.addPayment)
          ) : (
            <View style={componentStyles.headerProfile}>
              <View style={componentStyles.headerAvatar}>
                <Text
                  disableTranslation
                  style={[
                    componentStyles.headerInitials,
                    { color: colors.onPrimary },
                  ]}
                >
                  {(member.personName || "?")
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((part) => part.charAt(0).toUpperCase())
                    .join("")}
                </Text>
              </View>
              <View style={componentStyles.profileText}>
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[
                    componentStyles.headerName,
                    { color: colors.onPrimary },
                  ]}
                >
                  {member.personName ||
                    translateKey(en.equb.members.nameUnavailable)}
                </Text>
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[
                    componentStyles.headerSubtitle,
                    { color: colors.onPrimary },
                  ]}
                >
                  {i18n.t(translateKey(en.equb.valuePositionValueValue), {
                    value0: i18n.t(
                      translateKey(en.equb.memberOverview.roundNumber),
                      { number: round.roundNo },
                    ),
                    value1: member.positions.length === 1 ? "" : "s",
                    value2: member.positions.join(", "),
                  })}
                  {member.coMemberNames.length
                    ? ` · ${`${i18n.t(translateKey(en.equb.collection.sharedWith))} ${member.coMemberNames.join(", ")}`}`
                    : ""}
                </Text>
              </View>
            </View>
          )
        }
        headerRight={
          entryForm ? undefined : (
            <View style={componentStyles.headerStatus}>
              <Pill
                tone={statusTone(memberStatus.status)}
                label={
                  memberStatus.status === "IN_REVIEW"
                    ? translateKey(en.equb.collection.inReview)
                    : memberStatus.status === "PAID"
                      ? translateKey(en.edir.contributions.paid3)
                      : translateKey(en.common.unpaid, "common.unpaid")
                }
              />
            </View>
          )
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
          bankAccounts={bankAccounts}
          isMemberSelf={isMemberSelf}
          pendingRequests={pendingRequests}
          onCancel={() => setEntryForm(null)}
          onSaved={() => setEntryForm(null)}
        />
      ) : (
        <>
          <ScrollView
            contentContainerStyle={[styles.content, componentStyles.content]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  void Promise.all([
                    detailsQuery.refetch(),
                    queryClient.invalidateQueries({
                      queryKey: [
                        "equb-collection",
                        tenantId,
                        workspaceId,
                        cycleId,
                      ],
                    }),
                  ]).finally(() => setRefreshing(false));
                }}
                tintColor={colors.primary}
                colors={[colors.primary]}
              />
            }
          >
            <View
              style={[
                styles.card,
                componentStyles.card,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  componentStyles.summaryLabel,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {translateKey(en.equb.collection.roundSummary)}
              </Text>
              <View style={componentStyles.summaryTotalRow}>
                <View style={componentStyles.summaryCopy}>
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.summarySub,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {translateKey(en.equb.collection.totalAmountPaid)}
                  </Text>
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.summaryTotal,
                      { color: colors.onSurface },
                    ]}
                  >
                    {formatMoney(String(totalPaidAmount), currency)}
                  </Text>
                </View>
                <Text
                  disableTranslation
                  style={[
                    componentStyles.summaryPercent,
                    { color: toneColors(theme, summaryTone).fg },
                  ]}
                >
                  {`${summaryPercent}%`}
                </Text>
              </View>
              <ProgressBar percent={summaryPercent} tone={summaryTone} />
              <View
                style={[
                  componentStyles.amountStrip,
                  componentStyles.summaryStrip,
                  { backgroundColor: colors.surfaceVariant },
                ]}
              >
                {[
                  {
                    label: translateKey(en.equb.members.expectedContribution),
                    value: formatMoney(String(expectedAmount), currency),
                  },
                  {
                    label: translateKey(en.equb.collection.additionalSaving),
                    value: formatMoney(String(additionalAmount), currency),
                  },
                  {
                    label: translateKey(en.equb.collection.outstandingAmount),
                    value: formatMoney(String(roundOutstanding), currency),
                    color: roundOutstanding > 0 ? colors.error : undefined,
                  },
                ].map((cell) => (
                  <View key={cell.label} style={componentStyles.amountCell}>
                    <Text
                      disableTranslation
                      numberOfLines={2}
                      style={[
                        componentStyles.amountLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {cell.label}
                    </Text>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[
                        componentStyles.amountValue,
                        { color: cell.color ?? colors.onSurface },
                      ]}
                    >
                      {cell.value}
                    </Text>
                  </View>
                ))}
              </View>
              {penaltyOutstandingAmount > 0 ? (
                <View
                  style={[
                    componentStyles.penaltyNotice,
                    { backgroundColor: colors.errorContainer },
                  ]}
                >
                  <Gavel size={14} color={colors.error} />
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.penaltyNoticeLabel,
                      { color: colors.error },
                    ]}
                  >
                    {translateKey(en.equb.collection.penaltyOutstanding)}
                  </Text>
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.penaltyNoticeValue,
                      { color: colors.error },
                    ]}
                  >
                    {formatMoney(String(penaltyOutstandingAmount), currency)}
                  </Text>
                </View>
              ) : null}
            </View>
            {collectionRequests.map((request) => (
              <View
                key={request.requestId}
                style={[
                  styles.card,
                  componentStyles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: PAYMENT_REQUEST_BORDER,
                    borderWidth: 1.5,
                  },
                ]}
              >
                <View style={componentStyles.requestHeading}>
                  <Text
                    disableTranslation
                    style={[
                      styles.cardTitle,
                      componentStyles.requestTitle,
                      { color: colors.onSurface },
                    ]}
                  >
                    {translateKey(en.equb.collection.paymentRequest)}
                  </Text>
                </View>
                <DetailRow
                  label={translateKey(en.equb.collection.reportedAmount)}
                  value={formatMoney(
                    request.amount,
                    request.currency || currency,
                  )}
                />
                <DetailRow
                  label={translateKey(en.edir.contributions.paymentMethod)}
                  value={paymentMethodLabel(request.paymentMethod)}
                />
                {request.bankAccountName ? (
                  <>
                    <DetailRow
                      label={translateKey(en.equb.setup.bankName)}
                      value={request.bankAccountName}
                    />
                    {request.bankAccountNumber ? (
                      <CopyableInfoRow
                        inline
                        label={translateKey(en.equb.setup.accountNumber)}
                        value={request.bankAccountNumber}
                      />
                    ) : null}
                  </>
                ) : (
                  <DetailRow
                    label={translateKey(en.equb.setup.bankAccount)}
                    value={translateKey(
                      en.equb.collection.noBankAccountSelected,
                    )}
                  />
                )}
                <DetailRow
                  label={translateKey(en.equb.collection.paymentDate)}
                  value={request.paidAt.slice(0, 10)}
                />
                <CopyableInfoRow
                  inline
                  label={translateKey(
                    en.edir.financialregister.transactionReference,
                  )}
                  value={request.externalReference}
                />
                {request.memberNote ? (
                  <DetailRow
                    label={translateKey(en.edir.contributions.memberNote)}
                    value={request.memberNote}
                  />
                ) : null}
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
                    style={[
                      componentStyles.attachment,
                      {
                        borderColor: colors.outline,
                        backgroundColor: colors.secondaryContainer,
                      },
                    ]}
                  >
                    <ImageIcon size={20} color={colors.primary} />
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.attachmentText,
                        { color: colors.onSurface },
                      ]}
                    >
                      {previewingEvidenceId === request.requestId
                        ? i18n.t(
                            translateKey(en.equb.collection.loadingPreview),
                          )
                        : i18n.t(
                            translateKey(en.equb.collection.openAttachment),
                          )}
                    </Text>
                    <ExternalLink size={18} color={colors.onSurfaceVariant} />
                  </TouchableOpacity>
                ) : (
                  <DetailRow
                    label={translateKey(en.common.evidence)}
                    value={translateKey(en.equb.collection.notAttached)}
                    divider={false}
                  />
                )}
                {canRecord ? (
                  <View style={componentStyles.actionRow}>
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
                      textColor={colors.error}
                      contentStyle={componentStyles.rowButtonContent}
                      labelStyle={componentStyles.rowButtonLabel}
                      style={{
                        ...componentStyles.rowButton,
                        borderColor: colors.errorContainer,
                      }}
                    />
                    <Button
                      title={translateKey(en.common.approve, "common.approve")}
                      onPress={() => openReview(request.requestId, true)}
                      disabled={Boolean(reviewingRequest)}
                      loading={
                        reviewingRequest?.requestId === request.requestId &&
                        reviewingRequest?.approved === true
                      }
                      contentStyle={componentStyles.rowButtonContent}
                      labelStyle={componentStyles.rowButtonLabel}
                      style={componentStyles.rowButton}
                    />
                  </View>
                ) : null}
              </View>
            ))}
            {paidPayments.length > 0 ||
            (member.futureRoundPayments?.length ?? 0) > 0 ? (
              <View
                style={[
                  styles.card,
                  componentStyles.card,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.outlineVariant,
                  },
                ]}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={translateKey(
                    en.equb.collection.paymentDetails,
                  )}
                  accessibilityState={{ expanded: summaryExpanded }}
                  onPress={() => setSummaryExpanded((expanded) => !expanded)}
                  style={componentStyles.summaryHeading}
                >
                  <Text
                    disableTranslation
                    style={[
                      styles.cardTitle,
                      componentStyles.summaryCopy,
                      { color: colors.onSurface },
                    ]}
                  >
                    {translateKey(en.equb.collection.paymentDetails)}
                  </Text>
                  <View
                    style={{
                      transform: [
                        { rotate: summaryExpanded ? "180deg" : "0deg" },
                      ],
                    }}
                  >
                    <ChevronDown size={20} color={colors.onSurfaceVariant} />
                  </View>
                </TouchableOpacity>
                {summaryExpanded ? (
                  <>
                    {paidPayments.map((payment, index) => (
                      <View
                        key={payment.paymentId}
                        style={[
                          componentStyles.paymentEntry,
                          index > 0 && {
                            borderTopWidth: StyleSheet.hairlineWidth,
                            borderTopColor: colors.outlineVariant,
                          },
                        ]}
                      >
                        <View style={componentStyles.paymentHead}>
                          <IconTile icon={Banknote} tone="success" size={32} />
                          <View style={componentStyles.summaryCopy}>
                            <Text
                              disableTranslation
                              style={[
                                componentStyles.paymentAmount,
                                { color: colors.onSurface },
                              ]}
                            >
                              {formatMoney(
                                payment.amount,
                                payment.currency || currency,
                              )}
                            </Text>
                            <Text
                              disableTranslation
                              numberOfLines={1}
                              style={[
                                componentStyles.paymentMeta,
                                { color: colors.onSurfaceVariant },
                              ]}
                            >
                              {[
                                payment.paidAt?.slice(0, 10),
                                payment.paymentMethod
                                  ? paymentMethodLabel(payment.paymentMethod)
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </Text>
                          </View>
                          {payment.status ? (
                            <Pill
                              tone={paymentStatusTone(payment.status)}
                              label={formatStatus(payment.status)}
                            />
                          ) : null}
                        </View>
                        {payment.source && payment.source !== "SAVING" ? (
                          <DetailRow
                            label={translateKey(en.equb.collection.paymentType)}
                            value={translateKey(
                              payment.source === "ADDITIONAL_SAVING"
                                ? en.equb.collection.additionalSaving
                                : en.equb.collection.futureRoundPayment,
                            )}
                          />
                        ) : null}
                        {payment.targetRoundNo ? (
                          <DetailRow
                            label={translateKey(en.equb.collection.targetRound)}
                            value={String(payment.targetRoundNo)}
                          />
                        ) : null}
                        {payment.externalReference ? (
                          <CopyableInfoRow
                            inline
                            label={translateKey(
                              en.edir.financialregister.transactionReference,
                            )}
                            value={payment.externalReference}
                          />
                        ) : null}
                        {payment.bankAccountName ? (
                          <DetailRow
                            label={translateKey(en.equb.setup.bankName)}
                            value={payment.bankAccountName}
                          />
                        ) : null}
                        {payment.bankAccountNumber ? (
                          <CopyableInfoRow
                            inline
                            label={translateKey(en.equb.setup.accountNumber)}
                            value={payment.bankAccountNumber}
                          />
                        ) : null}
                        {payment.payerName ? (
                          <DetailRow
                            label={translateKey(en.equb.collection.paidBy)}
                            value={payment.payerName}
                          />
                        ) : null}
                        {/* Only when someone other than the payer approved it. */}
                        {payment.recordedByName &&
                        (payment.recordedByUserId && payment.payerUserId
                          ? payment.recordedByUserId !== payment.payerUserId
                          : payment.recordedByName !== payment.payerName) ? (
                          <DetailRow
                            label={translateKey(en.equb.collection.approvedBy)}
                            value={payment.recordedByName}
                          />
                        ) : null}
                        {payment.evidenceFileId ? (
                          <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={translateKey(
                              en.equb.collection.previewPaymentEvidence,
                            )}
                            onPress={() =>
                              void previewEvidence(
                                payment.evidenceFileId,
                                payment.paymentId,
                              )
                            }
                            disabled={previewingEvidenceId !== null}
                            style={[
                              componentStyles.attachment,
                              {
                                borderColor: colors.outline,
                                backgroundColor: colors.secondaryContainer,
                              },
                            ]}
                          >
                            <ImageIcon size={20} color={colors.primary} />
                            <Text
                              disableTranslation
                              style={[
                                componentStyles.attachmentText,
                                { color: colors.onSurface },
                              ]}
                            >
                              {previewingEvidenceId === payment.paymentId
                                ? i18n.t(
                                    translateKey(
                                      en.equb.collection.loadingPreview,
                                    ),
                                  )
                                : i18n.t(
                                    translateKey(
                                      en.equb.collection.openAttachment,
                                    ),
                                  )}
                            </Text>
                            <ExternalLink
                              size={18}
                              color={colors.onSurfaceVariant}
                            />
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    ))}
                    {member.futureRoundPayments?.map((payment) => (
                      <DetailRow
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
                  </>
                ) : null}
              </View>
            ) : null}
            {visiblePenalties.length ? (
              <View
                style={[
                  styles.card,
                  componentStyles.card,
                  componentStyles.penaltyCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.outlineVariant,
                  },
                ]}
              >
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={translateKey(
                    en.equb.collection.penaltyDetails,
                  )}
                  accessibilityState={{ expanded: penaltiesExpanded }}
                  onPress={() => setPenaltiesExpanded((expanded) => !expanded)}
                  style={componentStyles.collapsibleHeading}
                >
                  <Text
                    disableTranslation
                    style={[
                      styles.cardTitle,
                      componentStyles.summaryCopy,
                      { color: colors.onSurface },
                    ]}
                  >
                    {`${i18n.t(translateKey(en.equb.collection.penaltyDetails))} (${visiblePenalties.length})`}
                  </Text>
                  {/* Keep a waiting review visible while the card is collapsed. */}
                  {!penaltiesExpanded &&
                  visiblePenalties.some((penalty) =>
                    pendingRequests.some((request) =>
                      request.allocations.some(
                        (allocation) =>
                          allocation.obligationId === penalty.savingPenaltyId,
                      ),
                    ),
                  ) ? (
                    <Pill
                      tone="warning"
                      label={translateKey(en.equb.collection.inReview)}
                    />
                  ) : null}
                  <View
                    style={{
                      transform: [
                        { rotate: penaltiesExpanded ? "180deg" : "0deg" },
                      ],
                    }}
                  >
                    <ChevronDown size={20} color={colors.onSurfaceVariant} />
                  </View>
                </TouchableOpacity>
                {penaltiesExpanded &&
                  visiblePenalties.map((penalty, index) => {
                    const { type } = getPenaltyTypeAndDescription(
                      penalty.reason,
                    );
                    const paymentReport = penalty.paymentRequests?.[0];
                    const pendingPenaltyRequest = pendingRequests.find(
                      (request) =>
                        request.allocations.some(
                          (allocation) =>
                            allocation.obligationId === penalty.savingPenaltyId,
                        ),
                    );
                    const isOutstanding =
                      penalty.status === "UNPAID" ||
                      penalty.status === "OUTSTANDING";

                    return (
                      <View
                        key={penalty.savingPenaltyId}
                        style={[
                          componentStyles.penaltyEntry,
                          {
                            borderTopColor: colors.outlineVariant,
                            borderTopWidth:
                              index === 0 ? 0 : StyleSheet.hairlineWidth,
                          },
                        ]}
                      >
                        <View style={componentStyles.penaltyItem}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={i18n.t(
                              translateKey(en.equb.viewPaymentDetailsForValue),
                              { value0: penalty.reason },
                            )}
                            onPress={() => openPenaltyDetails(penalty)}
                            style={componentStyles.penaltyPressable}
                          >
                            <View style={componentStyles.penaltyMain}>
                              <IconTile
                                icon={Gavel}
                                tone="danger"
                                size={scale(36)}
                              />
                              <View style={componentStyles.penaltyTextBlock}>
                                <Text
                                  disableTranslation
                                  numberOfLines={1}
                                  style={[
                                    componentStyles.penaltyTitle,
                                    { color: colors.onSurface },
                                  ]}
                                >
                                  {type}
                                </Text>
                                <Text
                                  disableTranslation
                                  numberOfLines={1}
                                  style={[
                                    componentStyles.penaltySubtitle,
                                    { color: colors.onSurfaceVariant },
                                  ]}
                                >
                                  {`${i18n.t(translateKey(en.edir.contributions.paid3))} ${formatMoney(penalty.paidAmount, penalty.currency || currency)} ${i18n.t(translateKey(en.edir.ofValue), { value0: formatMoney(penalty.amount, penalty.currency || currency) })}`}
                                </Text>
                                {paymentReport && !pendingPenaltyRequest ? (
                                  <View
                                    style={componentStyles.penaltyStatusRow}
                                  >
                                    {paymentReport ? (
                                      <Pill
                                        tone={statusTone(paymentReport.status)}
                                        label={formatStatus(
                                          paymentReport.status,
                                        )}
                                      />
                                    ) : null}
                                  </View>
                                ) : null}
                              </View>
                            </View>
                          </Pressable>
                          {/* In review while a payment for it awaits approval; otherwise
                          Waive for an outstanding penalty, else its status. */}
                          {pendingPenaltyRequest ? (
                            <Pill
                              tone="warning"
                              label={translateKey(en.equb.collection.inReview)}
                            />
                          ) : isOutstanding &&
                            canRecord &&
                            Number(penalty.paidAmount) === 0 ? (
                            <TouchableOpacity
                              accessibilityRole="button"
                              accessibilityLabel={i18n.t(
                                translateKey(en.equb.waivePenaltyValue),
                                {
                                  value0: penalty.reason,
                                },
                              )}
                              onPress={() => openWaiver(penalty)}
                              style={[
                                componentStyles.waiveInlineButton,
                                { borderColor: colors.outline },
                              ]}
                            >
                              <Text
                                disableTranslation
                                style={[
                                  componentStyles.waiveText,
                                  { color: colors.onSurface },
                                ]}
                              >
                                {translateKey(
                                  en.equb.collection.waive,
                                  "equb.collection.waive",
                                )}
                              </Text>
                            </TouchableOpacity>
                          ) : (
                            <Pill
                              tone={statusTone(penalty.status)}
                              label={formatStatus(penalty.status)}
                            />
                          )}
                        </View>
                        {canRecord &&
                        pendingPenaltyRequest &&
                        isPenaltyOnlyRequest(pendingPenaltyRequest) ? (
                          <View style={componentStyles.actionRow}>
                            <Button
                              title={translateKey(
                                en.common.reject,
                                "common.reject",
                              )}
                              onPress={() =>
                                openReview(
                                  pendingPenaltyRequest.requestId,
                                  false,
                                )
                              }
                              disabled={Boolean(reviewingRequest)}
                              loading={
                                reviewingRequest?.requestId ===
                                  pendingPenaltyRequest.requestId &&
                                reviewingRequest?.approved === false
                              }
                              mode={buttonMode.OUTLINE}
                              tranparent
                              textColor={colors.error}
                              style={{
                                ...componentStyles.penaltyReviewButton,
                                borderColor: colors.errorContainer,
                              }}
                            />
                            <Button
                              title={translateKey(
                                en.common.approve,
                                "common.approve",
                              )}
                              onPress={() =>
                                openReview(
                                  pendingPenaltyRequest.requestId,
                                  true,
                                )
                              }
                              disabled={Boolean(reviewingRequest)}
                              loading={
                                reviewingRequest?.requestId ===
                                  pendingPenaltyRequest.requestId &&
                                reviewingRequest?.approved === true
                              }
                              style={componentStyles.penaltyReviewButton}
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
              </View>
            ) : null}
          </ScrollView>
          {(() => {
            // Shown even when nothing is outstanding (e.g. to pay ahead for later rounds).
            const showAddPayment =
              canRecord &&
              !detailsQuery.isFetching &&
              pendingRequests.length === 0;
            const showReport =
              !canRecord &&
              isMemberSelf &&
              outstandingAmount +
                additionalOutstandingAmount +
                penaltyOutstandingAmount >
                0;
            const showAddPenalty = canRecord;
            if (!showAddPayment && !showReport && !showAddPenalty) return null;
            return (
              <View
                style={[
                  componentStyles.footer,
                  {
                    backgroundColor: colors.surface,
                    borderTopColor: colors.outlineVariant,
                  },
                ]}
              >
                {showAddPenalty ? (
                  <Button
                    title={translateKey(en.edir.contributions.addPenalty)}
                    onPress={openPenaltyForm}
                    mode={buttonMode.OUTLINE}
                    tranparent
                    textColor={colors.primary}
                    style={componentStyles.rowButton}
                  />
                ) : null}
                {showAddPayment ? (
                  <Button
                    title={translateKey(en.equb.collection.addPayment2)}
                    onPress={() => setEntryForm("payment")}
                    style={componentStyles.rowButton}
                  />
                ) : null}
                {showReport ? (
                  <Button
                    title={
                      pendingRequests.length
                        ? translateKey(en.equb.collection.paymentAwaitingReview)
                        : translateKey(en.equb.collection.reportPayment)
                    }
                    onPress={() => setEntryForm("payment")}
                    disabled={pendingRequests.length > 0}
                    style={componentStyles.rowButton}
                  />
                ) : null}
              </View>
            );
          })()}
        </>
      )}
    </View>
  );
}

const componentStyles = StyleSheet.create({
  screen: { flex: 1 },
  profileText: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  sheetTitle: {
    gap: 4,
  },
  sheetSubtitle: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSans",
  },
  headerProfile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerAvatar: {
    width: scale(34),
    height: scale(34),
    borderRadius: scale(17),
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  headerInitials: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  headerName: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  headerSubtitle: {
    fontSize: scale(10.5),
    opacity: 0.85,
  },
  headerStatus: {
    marginRight: 12,
    marginLeft: 4,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  rowButton: {
    flex: 1,
    marginTop: 0,
    marginBottom: 0,
    borderRadius: 14,
  },
  rowButtonContent: { height: 40 },
  rowButtonLabel: { fontSize: scale(12) },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
  },
  collapsibleHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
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
  paymentDetails: {
    marginTop: 8,
  },
  paymentEntry: {
    paddingTop: 10,
    paddingBottom: 4,
  },
  paymentHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingBottom: 4,
  },
  paymentAmount: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  paymentMeta: {
    fontSize: scale(10.5),
  },
  summaryLabel: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.5,
    textTransform: "uppercase",
  },
  summaryTotalRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    marginTop: 4,
    marginBottom: 6,
  },
  summarySub: {
    fontSize: scale(11),
  },
  summaryTotal: {
    fontSize: scale(22),
    fontFamily: "PlusJakartaSansBold",
  },
  summaryPercent: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
    paddingBottom: 4,
  },
  summaryStrip: {
    marginTop: 10,
  },
  penaltyNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 8,
  },
  penaltyNoticeLabel: {
    flex: 1,
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  penaltyNoticeValue: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
  },
  penaltyRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  dialogBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(23, 50, 77, 0.45)",
    paddingHorizontal: 22,
  },
  dialog: {
    width: "100%",
    maxWidth: 440,
    borderRadius: 24,
    padding: 22,
    gap: 16,
  },
  dialogTitle: {
    fontSize: scale(16.5),
    fontFamily: "PlusJakartaSansBold",
  },
  dialogText: {
    fontSize: scale(12),
    lineHeight: scale(17.5),
  },
  dialogSummary: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  dialogSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9,
  },
  dialogValue: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  dialogLabel: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  dialogInput: {
    minHeight: 76,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    textAlignVertical: "top",
    fontSize: scale(13),
    fontFamily: "PlusJakartaSans",
  },
  dialogError: {
    fontSize: scale(11),
  },
  dialogButton: {
    flex: 1,
    marginTop: 0,
    marginBottom: 0,
    borderRadius: 16,
  },
  dialogButtonContent: { height: 50, paddingHorizontal: 4 },
  dialogButtonLabel: {
    fontSize: scale(13.5),
    lineHeight: scale(17),
    marginHorizontal: 8,
  },
  dialogDivider: {
    borderTopWidth: 1,
    borderStyle: "dashed",
  },
  dialogHint: {
    textAlign: "center",
    fontSize: scale(11),
  },
  sheetBody: {
    gap: 12,
    paddingVertical: 4,
  },
  sheetHero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sheetSection: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  sheetSectionTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
    paddingTop: 8,
    paddingBottom: 2,
  },
  sheetHistoryItem: {
    paddingBottom: 8,
  },
  penaltyEntry: {
    gap: 8,
    paddingBottom: 4,
  },
  penaltyReviewButton: {
    flex: 1,
    marginTop: 0,
    marginBottom: 0,
    borderRadius: 12,
    height: 40,
  },
  penaltyCard: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  penaltyItem: {
    alignSelf: "stretch",
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 4,
  },
  penaltyPressable: {
    flex: 1,
    minWidth: 0,
  },
  penaltyMain: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  penaltyTitle: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  penaltySubtitle: {
    fontSize: scale(11),
  },
  waiveText: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
  penaltyTextBlock: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  penaltyRowDetails: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  penaltyStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  penaltyReportStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  penaltyReportLabel: {
    fontSize: scale(10),
  },
  penaltyTypeText: {
    flexShrink: 1,
  },
  penaltyNumber: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  penaltyViewAction: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  penaltyViewText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  waiveInlineButton: {
    minHeight: scale(32),
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  actions: { gap: 8 },
  card: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 4,
  },
  content: {
    padding: 12,
    paddingBottom: 20,
    gap: 10,
  },
  amountStrip: {
    flexDirection: "row",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  amountCell: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  amountLabel: {
    fontSize: scale(9.5),
    lineHeight: scale(13),
  },
  amountValue: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  requestHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  requestTitle: {
    flex: 1,
  },
  actionButton: {
    marginBottom: 0,
  },
  copyReferenceButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
  },
  detailLabel: {
    flexShrink: 1,
    fontSize: scale(12),
  },
  detailValueWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
    maxWidth: "60%",
  },
  detailValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  copyInlineButton: {
    width: 26,
    height: 26,
    alignItems: "center",
    justifyContent: "center",
  },
  attachment: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginTop: 4,
  },
  attachmentText: {
    flex: 1,
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  evidenceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
});
