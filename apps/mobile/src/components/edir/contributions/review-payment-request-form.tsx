import { InfoRow } from "@/src/components/common/workspace-components";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import {
  reviewPaymentRequest,
  type ContributionScope,
} from "./contribution-data";
import { DecisionField, type ReviewDecision } from "./decision-field";
import { EvidencePreview } from "./evidence-preview";
import {
  formatDate,
  formatEtb,
  paymentMethodLabel,
  type Obligation,
  type PaymentRequest,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type ReviewValues = { decision: ReviewDecision; reviewNote: string };

function reviewSchema(cannotApprove: boolean) {
  return z
    .object({
      decision: z.enum(["APPROVED", "REJECTED"]),
      reviewNote: z
        .string()
        .trim()
        .max(
          1000,
          translateKey(en.edir.contributions.keepTheNoteUnder1000Characters),
        ),
    })
    .refine((values) => !(cannotApprove && values.decision === "APPROVED"), {
      path: ["decision"],
      message: translateKey(
        en.edir.contributions
          .theReportedPaymentIsGreaterThanTheRemainingBalanceRejectTheRequestOrResolveTheRecordedBalanceFirst,
      ),
    });
}

export function ReviewPaymentRequestForm({
  scope,
  request,
  obligation,
  onDone,
}: {
  scope: ContributionScope;
  request: PaymentRequest;
  obligation: Obligation | null;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const requested = Number(request.amount);
  const outstanding = Number(obligation?.outstandingAmount ?? 0);
  const paid = Number(obligation?.allocatedAmount ?? 0);
  const cannotApprove =
    !obligation || requested > outstanding || outstanding <= 0;

  const fields: FieldConfig<ReviewValues>[] = [
    {
      name: "decision",
      element: DecisionField,
      props: { label: translateKey(en.edir.decision) },
    },
    {
      name: "reviewNote",
      element: TextArea,
      props: {
        label: translateKey(en.edir.contributions.reviewNoteOptional),
        placeholder: translateKey(en.edir.contributions.addANoteForTheMember),
        mode: textInputMode.OUTLINE,
        numberOfLines: 3,
        maxLength: 1000,
      },
    },
  ];

  async function save(values: ReviewValues) {
    const parsed = EdirValidation.PaymentRequestReview.safeParse({
      decision: values.decision,
      reviewNote: values.reviewNote.trim(),
    });
    if (!parsed.success) return;
    setSaving(true);
    try {
      await reviewPaymentRequest(scope, request.requestId, parsed.data);
      Toast.show({
        type: "success",
        text1:
          values.decision === "APPROVED"
            ? "Payment request approved and recorded."
            : "Payment request rejected.",
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<ReviewValues>
      headerTitle={translateKey(en.edir.contributions.reviewPaymentRequest)}
      defaultValues={{
        decision: cannotApprove ? "REJECTED" : "APPROVED",
        reviewNote: "",
      }}
      schema={reviewSchema(cannotApprove)}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.submitReview)}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <View style={{ gap: 12 }}>
          <View
            style={{
              borderRadius: 12,
              padding: 12,
              gap: 2,
              backgroundColor: colors.surfaceVariant,
            }}
          >
            <Text
              disableTranslation
              style={{
                color: colors.onSurface,
                fontFamily: "PlusJakartaSansSemiBold",
                fontSize: scale(13),
              }}
            >
              {request.memberName ??
                obligation?.memberName ??
                translateKey(en.equb.member.member)}
              {request.memberNumber ? ` · #${request.memberNumber}` : ""}
            </Text>
            <Text
              disableTranslation
              style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
            >
              {translateKey(
                en.edir.contributions.submitted,
                "edir.contributions.submitted",
              )}{" "}
              {formatDate(request.submittedAt)}
            </Text>
          </View>
          <View>
            <InfoRow
              label={translateKey(en.edir.contributions.obligationTotal)}
              value={obligation ? formatEtb(obligation.amount) : "Unavailable"}
            />
            <InfoRow
              label={translateKey(en.edir.contributions.paidSoFar)}
              value={obligation ? formatEtb(paid) : "-"}
            />
            <InfoRow
              label={translateKey(en.edir.contributions.balanceBeforeApproval)}
              value={obligation ? formatEtb(outstanding) : "-"}
            />
            <InfoRow
              label={translateKey(en.edir.contributions.amountReportedAsPaid)}
              value={formatEtb(requested)}
            />
            <InfoRow
              label={translateKey(en.edir.contributions.balanceAfterApproval)}
              value={
                obligation
                  ? formatEtb(Math.max(0, outstanding - requested))
                  : "-"
              }
            />
            <InfoRow
              label={translateKey(en.edir.contributions.paymentMethod)}
              value={paymentMethodLabel(request.paymentMethod)}
            />
            <InfoRow
              label={translateKey(en.edir.contributions.datePaid)}
              value={formatDate(request.paidAt)}
            />
            {request.externalReference ? (
              <InfoRow
                label={translateKey(en.common.reference)}
                value={request.externalReference}
              />
            ) : null}
            {request.memberNote ? (
              <InfoRow
                label={translateKey(en.edir.contributions.memberNote)}
                value={request.memberNote}
              />
            ) : null}
          </View>
          {request.evidenceFileId ? (
            <EvidencePreview
              tenantId={scope.tenantId}
              fileId={request.evidenceFileId}
              filename={request.evidenceFilename}
            />
          ) : null}
          {cannotApprove ? (
            <Text style={{ color: colors.error, fontSize: scale(12) }}>
              {translateKey(
                en.edir.contributions
                  .theReportedPaymentIsGreaterThanTheCurrentRemainingBalanceDoNotApproveItRejectTheRequestOrResolveTheRecordedBalanceFirst,
              )}
            </Text>
          ) : null}
        </View>
      }
      bottomElement={<View style={{ height: 24 }} />}
    />
  );
}
