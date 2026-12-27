import i18n from "@/i18n";
import { Banner, toneColors } from "@/src/components/ui/design-kit";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextArea, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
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
  formatDateTime,
  paymentMethodLabel,
  type Obligation,
  type PaymentRequest,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const tr = (key: string) => i18n.t(translateKey(key));

const formatAmount = (value?: string | number | null) =>
  `${Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

type DetailRow = {
  key: string;
  label: string;
  value: string;
  color?: string;
  highlight?: boolean;
};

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
  const theme = useTheme();
  const { colors } = theme;
  const [saving, setSaving] = useState(false);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const requested = Number(request.amount);
  const outstanding = Number(obligation?.outstandingAmount ?? 0);
  const paid = Number(obligation?.allocatedAmount ?? 0);
  const cannotApprove =
    !obligation || requested > outstanding || outstanding <= 0;

  const success = toneColors(theme, "success").fg;
  const memberName =
    request.memberName ?? obligation?.memberName ?? tr(en.equb.member.member);
  const amountRows: DetailRow[] = [
    {
      key: "total",
      label: en.edir.contributions.obligationTotal,
      value: obligation ? formatAmount(obligation.amount) : "-",
    },
    {
      key: "paid",
      label: en.edir.contributions.paidSoFar,
      value: obligation ? formatAmount(paid) : "-",
    },
    {
      key: "before",
      label: en.edir.contributions.balanceBeforeApproval,
      value: obligation ? formatAmount(outstanding) : "-",
    },
    {
      key: "reported",
      label: en.edir.contributions.amountReportedAsPaid,
      value: formatAmount(requested),
      highlight: true,
    },
    {
      key: "after",
      label: en.edir.contributions.balanceAfterApproval,
      value: obligation
        ? formatAmount(Math.max(0, outstanding - requested))
        : "-",
      color: success,
    },
  ];
  const detailRows: DetailRow[] = [
    {
      key: "method",
      label: en.edir.contributions.paymentMethod,
      value: paymentMethodLabel(request.paymentMethod),
    },
    {
      key: "date",
      label: en.edir.contributions.datePaid,
      value: formatDateTime(request.paidAt),
    },
    ...(request.externalReference
      ? [
          {
            key: "reference",
            label: en.common.reference,
            value: request.externalReference,
          },
        ]
      : []),
    ...(request.memberNote
      ? [
          {
            key: "note",
            label: en.edir.contributions.memberNote,
            value: request.memberNote,
          },
        ]
      : []),
  ];

  function renderRows(rows: DetailRow[], footer?: ReactNode) {
    return (
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        {rows.map((row, index) => {
          const next = rows[index + 1];
          const divider =
            Boolean(footer) || index < rows.length - 1
              ? !row.highlight && !next?.highlight
              : false;
          return (
            <View
              key={row.key}
              style={[
                styles.row,
                row.highlight && [
                  styles.highlightRow,
                  { backgroundColor: colors.primaryContainer },
                ],
                divider && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.outline,
                },
              ]}
            >
              <Text
                disableTranslation
                style={[
                  styles.rowLabel,
                  {
                    color: row.highlight
                      ? colors.primary
                      : colors.onSurfaceVariant,
                  },
                  row.highlight && styles.highlightLabel,
                ]}
              >
                {tr(row.label)}
              </Text>
              <Text
                disableTranslation
                style={[
                  styles.rowValue,
                  {
                    color:
                      row.color ??
                      (row.highlight ? colors.primary : colors.onSurface),
                  },
                  row.highlight && styles.highlightValue,
                ]}
              >
                {row.value}
              </Text>
            </View>
          );
        })}
        {footer ? <View style={styles.cardFooter}>{footer}</View> : null}
      </View>
    );
  }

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

  function confirmReview(values: ReviewValues) {
    if (saving) return;
    const approving = values.decision === "APPROVED";
    const options = { name: memberName, amount: formatAmount(requested) };
    openConfirmationModal({
      title: tr(
        approving
          ? en.edir.contributions.confirmApprovePaymentTitle
          : en.edir.contributions.confirmRejectPaymentTitle,
      ),
      content: i18n.t(
        translateKey(
          approving
            ? en.edir.contributions.confirmApprovePaymentMessage
            : en.edir.contributions.confirmRejectPaymentMessage,
        ),
        options,
      ),
      okButtonText: tr(
        approving
          ? en.edir.contributions.approve
          : en.edir.contributions.reject,
      ),
      cancelButtonText: tr(en.common.cancel),
      onOk: () => void save(values),
      onCancel: () => {},
    });
    openModal({
      ...defaultModalProps,
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
  }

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
      backInHeader
      headerTitle={
        <View style={styles.headerRow}>
          <View
            style={[
              styles.avatar,
              { backgroundColor: colors.primaryContainer },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.avatarText, { color: colors.primary }]}
            >
              {initials(memberName)}
            </Text>
          </View>
          <View style={styles.memberCopy}>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.memberName, { color: colors.onPrimary }]}
            >
              {memberName}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.caption, { color: colors.onPrimary }]}
            >
              {`${tr(en.edir.contributions.submitted)} ${formatDateTime(request.submittedAt)}`}
            </Text>
          </View>
        </View>
      }
      defaultValues={{
        decision: cannotApprove ? "REJECTED" : "APPROVED",
        reviewNote: "",
      }}
      schema={reviewSchema(cannotApprove)}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.submitReview)}
      loading={saving}
      disabled={saving}
      onSubmit={confirmReview}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <View style={styles.top}>
          {renderRows(amountRows)}
          {renderRows(
            detailRows,
            request.evidenceFileId ? (
              <EvidencePreview
                tenantId={scope.tenantId}
                fileId={request.evidenceFileId}
                filename={request.evidenceFilename}
                variant="box"
              />
            ) : null,
          )}

          {cannotApprove ? (
            <Banner
              tone="danger"
              message={tr(
                en.edir.contributions
                  .theReportedPaymentIsGreaterThanTheCurrentRemainingBalanceDoNotApproveItRejectTheRequestOrResolveTheRecordedBalanceFirst,
              )}
            />
          ) : null}
        </View>
      }
      bottomElement={<View style={{ height: 12 }} />}
    />
  );
}

const styles = StyleSheet.create({
  top: { gap: 10, marginBottom: 10 },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 4,
    overflow: "hidden",
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  memberCopy: { flexShrink: 1, minWidth: 0, gap: 1 },
  memberName: { fontSize: scale(15), fontFamily: "PlusJakartaSansBold" },
  caption: { fontSize: scale(10.5), opacity: 0.85 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 9,
    borderStyle: "dashed",
  },
  highlightRow: {
    marginHorizontal: -14,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  rowLabel: { fontSize: scale(11.5) },
  highlightLabel: { fontFamily: "PlusJakartaSansSemiBold" },
  rowValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  highlightValue: { fontSize: scale(14.5), fontFamily: "PlusJakartaSansBold" },
  cardFooter: { paddingTop: 10, paddingBottom: 10 },
});
