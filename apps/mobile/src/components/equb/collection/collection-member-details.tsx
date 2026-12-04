import Button, { buttonMode } from "@/src/components/ui/button";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { InfoRow } from "@/src/components/common/workspace-components";
import { Index as Header } from "@/src/components/common/header";
import { Text } from "@/src/components/ui/text";
import { StatusIndicator } from "../../common/status";
import { getEqubRoundMemberStatus } from "../../../../../../packages/contracts/src/equb";
import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useState } from "react";
import { Modal, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import type {
  EqubCollectionCellDetail,
  EqubRoundGroup,
  EqubRoundMemberRow,
  EqubSavingPayment,
  EqubSavingRequest,
} from "../../../../../../packages/contracts/src/equb";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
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

type EntryForm = "payment" | "penalty" | null;
type EvidencePreview = {
  mediaType: string;
  uri?: string;
} | null;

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

export function CollectionMemberDetails({
  tenantId,
  workspaceId,
  cycleId,
  round,
  member,
  currency,
  paymentMethods,
  canRecord,
  onBack,
}: {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  round: EqubRoundGroup;
  member: EqubRoundMemberRow;
  currency: string;
  paymentMethods: string[];
  canRecord: boolean;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [entryForm, setEntryForm] = useState<EntryForm>(null);
  const [reviewingRequest, setReviewingRequest] = useState<{
    requestId: string;
    approved: boolean;
  } | null>(null);
  const [evidencePreview, setEvidencePreview] = useState<EvidencePreview>(null);
  const [previewingRequestId, setPreviewingRequestId] = useState<string | null>(
    null,
  );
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
  const paidPayments = Array.from(
    details
      .flatMap((detail) => detail.payments)
      .reduce((paymentsById, payment) => {
        const existing = paymentsById.get(payment.paymentId);
        if (existing) {
          paymentsById.set(payment.paymentId, {
            ...existing,
            amount: String(Number(existing.amount) + Number(payment.amount)),
          });
        } else {
          paymentsById.set(payment.paymentId, payment);
        }
        return paymentsById;
      }, new Map<string, EqubSavingPayment>())
      .values(),
  );

  async function reviewRequest(requestId: string, approved: boolean) {
    setReviewingRequest({ requestId, approved });
    try {
      await apiRequest(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/requests/${encodeURIComponent(requestId)}`,
        { method: "PUT", data: { approved } },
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
          ? "Payment approved and recorded"
          : "Payment request rejected",
      });
    } catch (error) {
      Toast.show({
        type: "error",
        text1: approved
          ? "Could not approve payment"
          : "Could not reject payment",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setReviewingRequest(null);
    }
  }

  async function previewEvidence(request: EqubSavingRequest) {
    if (!request.evidenceFileId) return;
    setPreviewingRequestId(request.requestId);
    try {
      const file = await apiRequest<Blob>(
        `/api/platform/tenants/${encodeURIComponent(tenantId)}/files/${encodeURIComponent(request.evidenceFileId)}`,
        { responseType: "blob" },
      );
      const mediaType = file.type.split(";")[0];
      if (mediaType !== "application/pdf" && !mediaType.startsWith("image/")) {
        throw new Error("This evidence file type cannot be previewed.");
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
        text1: "Could not preview evidence",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setPreviewingRequestId(null);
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
            accessibilityLabel="Close evidence preview"
            onPress={() => setEvidencePreview(null)}
            style={componentStyles.previewClose}
          >
            <Text disableTranslation style={{ color: colors.onPrimary }}>
              Close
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
              PDF preview is not available in the app yet.
            </Text>
          ) : null}
        </View>
      </Modal>
      <Header
        title={
          entryForm
            ? entryForm === "payment"
              ? "Add payment"
              : "Add penalty"
            : member.personName || "Member details"
        }
        onBackPress={handleBack}
        animateBackIcon={false}
      />
      {detailsQuery.isLoading ? (
        <LoadingWorkspace />
      ) : detailsQuery.error ? (
        <WorkspaceMessage
          title="Member details unavailable"
          description="We could not load this member's round details. Check your connection and try again."
          action={
            <Button
              title="Try again"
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
        <ScrollView contentContainerStyle={styles.content}>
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
                  Round summary
                </Text>
                <Text
                  disableTranslation
                  style={[styles.body, { color: colors.onSurfaceVariant }]}
                >
                  {`${round.label} · Position${member.positions.length === 1 ? "" : "s"} ${member.positions.join(", ")}`}
                </Text>
                {member.coMemberNames.length ? (
                  <Text
                    disableTranslation
                    style={[styles.body, { color: colors.onSurfaceVariant }]}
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
                      ? "Paid"
                      : "Unpaid"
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
              label="Expected contribution"
              value={formatMoney(String(expectedAmount), currency)}
            />
            {additionalAmount > 0 ? (
              <InfoRow
                label="Additional saving"
                value={formatMoney(String(additionalAmount), currency)}
              />
            ) : null}
            <InfoRow
              label="Total amount paid"
              value={formatMoney(String(totalPaidAmount), currency)}
            />
            <InfoRow
              label="Outstanding amount"
              value={formatMoney(String(totalOutstandingAmount), currency)}
            />
            {penaltyOutstandingAmount > 0 ? (
              <InfoRow
                label="Penalty outstanding"
                value={formatMoney(String(penaltyOutstandingAmount), currency)}
              />
            ) : null}
            {memberStatus.status === "PAID" && paidPayments.length > 0 ? (
              <View style={componentStyles.paymentDetails}>
                <Text
                  disableTranslation
                  style={[styles.cardTitle, { color: colors.onSurface }]}
                >
                  Payment details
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
                        label="Payment date"
                        value={payment.paidAt.slice(0, 10)}
                      />
                    ) : null}
                    {payment.paymentMethod ? (
                      <InfoRow
                        label="Payment method"
                        value={paymentMethodLabel(payment.paymentMethod)}
                      />
                    ) : null}
                    {payment.externalReference ? (
                      <InfoRow
                        label="Transaction reference"
                        value={payment.externalReference}
                      />
                    ) : null}
                    {payment.payerName ? (
                      <InfoRow label="Paid by" value={payment.payerName} />
                    ) : null}
                    {payment.recordedByName ? (
                      <InfoRow
                        label="Recorded by"
                        value={payment.recordedByName}
                      />
                    ) : null}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
          {pendingRequests.map((request) => (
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
                Payment reported by member
              </Text>
              <InfoRow
                label="Reported amount"
                value={formatMoney(
                  request.amount,
                  request.currency || currency,
                )}
              />
              <InfoRow
                label="Payment method"
                value={paymentMethodLabel(request.paymentMethod)}
              />
              <InfoRow
                label="Payment date"
                value={request.paidAt.slice(0, 10)}
              />
              <InfoRow
                label="Transaction reference"
                value={request.externalReference || "—"}
              />
              {request.memberNote ? (
                <InfoRow label="Member note" value={request.memberNote} />
              ) : null}
              <View style={componentStyles.evidenceRow}>
                <Text
                  disableTranslation
                  style={[styles.body, { color: colors.onSurfaceVariant }]}
                >
                  Evidence
                </Text>
                {request.evidenceFileId ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Preview payment evidence"
                    onPress={() => void previewEvidence(request)}
                    disabled={previewingRequestId === request.requestId}
                  >
                    <Text
                      disableTranslation
                      style={[styles.body, { color: colors.primary }]}
                    >
                      {previewingRequestId === request.requestId
                        ? "Loading preview..."
                        : "Preview"}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text
                    disableTranslation
                    style={[styles.body, { color: colors.onSurface }]}
                  >
                    Not attached
                  </Text>
                )}
              </View>
              {canRecord ? (
                <View style={componentStyles.actions}>
                  <Button
                    title="Approve and record"
                    onPress={() => void reviewRequest(request.requestId, true)}
                    disabled={Boolean(reviewingRequest)}
                    loading={
                      reviewingRequest?.requestId === request.requestId &&
                      reviewingRequest?.approved === true
                    }
                    style={componentStyles.actionButton}
                  />
                  <Button
                    title="Reject"
                    onPress={() => void reviewRequest(request.requestId, false)}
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
          {canRecord ? (
            <View style={componentStyles.actions}>
              <Button
                title="Add Payment"
                onPress={() => setEntryForm("payment")}
                disabled={
                  outstandingAmount <= 0 && penaltyOutstandingAmount <= 0
                }
                style={componentStyles.actionButton}
                labelStyle={{
                  textTransform: "none",
                  fontFamily: "PlusJakartaSansMedium",
                  fontSize: scale(13),
                }}
              />
              <Button
                title="Add Penalty"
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
      )}
    </View>
  );
}

const componentStyles = StyleSheet.create({
  screen: { flex: 1 },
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
