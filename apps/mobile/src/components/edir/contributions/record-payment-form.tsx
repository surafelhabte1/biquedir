import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import {
  FormWrapper,
  type FieldConfig,
  type FormWrapperRef,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import i18n from "@/i18n";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import {
  recordContributionPayment,
  type ContributionScope,
} from "./contribution-data";
import {
  addisDateTimeIso,
  formatDate,
  formatEtb,
  isTransfer,
  localDate,
  localTime,
  paymentInputAmount,
  type Obligation,
  type PaymentMethod,
} from "./types";
import { PaymentMethodSegment } from "./payment-method-segment";
import { ReceivedDateTimeField } from "./received-date-time-field";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type PaymentValues = {
  amount: string;
  paymentMethod: PaymentMethod;
  paidDate: string;
  paidTime: string;
  externalReference: string;
  evidenceFileId: string;
};

function paymentSchema(outstanding: number) {
  return z
    .object({
      amount: z
        .string()
        .trim()
        .regex(
          /^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/,
          translateKey(en.edir.contributions.enterAValidAmount),
        )
        .refine(
          (value) => Number(value) > 0,
          translateKey(en.edir.contributions.enterAnAmountGreaterThanZero),
        )
        .refine(
          (value) => Number(value) <= outstanding,
          i18n.t(
            translateKey(
              en.edir.contributions.paymentExceedsOutstandingBalance,
            ),
            { balance: formatEtb(outstanding) },
          ),
        ),
      paymentMethod: z.enum(["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"]),
      paidDate: z
        .string()
        .min(
          1,
          translateKey(
            en.edir.contributions.chooseTheDateThePaymentWasReceived,
          ),
        ),
      paidTime: z
        .string()
        .regex(
          /^([01]\d|2[0-3]):[0-5]\d$/,
          translateKey(en.edir.contributions.chooseATime),
        ),
      externalReference: z.string().trim().max(200),
      evidenceFileId: z.string(),
    })
    .superRefine((values, context) => {
      if (
        isTransfer(values.paymentMethod) &&
        !values.externalReference.trim()
      ) {
        context.addIssue({
          code: "custom",
          path: ["externalReference"],
          message: translateKey(en.edir.contributions.transactionIdRequired),
        });
      }
      const paidAt = addisDateTimeIso(values.paidDate, values.paidTime);
      if (paidAt && Date.parse(paidAt) > Date.now()) {
        context.addIssue({
          code: "custom",
          path: ["paidDate"],
          message: translateKey(
            en.edir.contributions.thePaymentCannotBeReceivedInTheFuture,
          ),
        });
      }
    });
}

export function RecordPaymentForm({
  scope,
  obligation,
  onDone,
  onCancel,
  headerShown = true,
}: {
  scope: ContributionScope;
  obligation: Obligation;
  onDone: () => Promise<void>;
  onCancel?: () => void;
  headerShown?: boolean;
}) {
  const { colors } = useTheme();
  const formRef = useRef<FormWrapperRef<PaymentValues>>(null);
  const [now] = useState(() => new Date());
  const [paidTime, setPaidTime] = useState(() => localTime(now));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const outstanding = Number(obligation.outstandingAmount);
  const isContribution = obligation.type === "REGULAR_CONTRIBUTION";

  const fields: FieldConfig<PaymentValues>[] = [
    {
      name: "amount",
      element: TextInput,
      props: {
        label: translateKey(en.edir.amountReceivedETB),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "paymentMethod",
      element: PaymentMethodSegment,
      props: { label: translateKey(en.edir.contributions.paymentMethod) },
    },
    {
      name: "paidDate",
      element: ReceivedDateTimeField,
      props: {
        timeValue: paidTime,
        onTimeChange: (time: string) => {
          setPaidTime(time);
          formRef.current?.setValue("paidTime", time);
        },
      },
    },
    {
      name: "externalReference",
      element: TextInput,
      dependsOn: "paymentMethod",
      showIf: (method) => isTransfer(String(method)),
      props: {
        label: translateKey(en.edir.contributions.transactionId),
        placeholder: translateKey(en.edir.contributions.eGTxn123456),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
    },
    {
      name: "evidenceFileId",
      element: EvidenceUploadField,
      dependsOn: "paymentMethod",
      showIf: (method) => isTransfer(String(method)),
      props: { tenantId: scope.tenantId, onUploadingChange: setUploading },
    },
  ];

  async function save(values: PaymentValues) {
    setError("");
    const transfer = isTransfer(values.paymentMethod);
    const parsed = EdirValidation.ContributionPaymentCreate.safeParse({
      membershipId: obligation.membershipId,
      obligationId: obligation.obligationId,
      amount: values.amount.trim(),
      currency: "ETB",
      paymentMethod: values.paymentMethod,
      paidAt: addisDateTimeIso(values.paidDate, values.paidTime),
      externalReference: transfer ? values.externalReference.trim() : "",
      ...(transfer && values.evidenceFileId
        ? { evidenceFileId: values.evidenceFileId }
        : {}),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          translateKey(en.edir.contributions.reviewThePaymentDetails),
      );
      return;
    }
    setSaving(true);
    try {
      await recordContributionPayment(scope, parsed.data);
      Toast.show({
        type: "success",
        text1: isContribution
          ? translateKey(en.edir.contributions.contributionPaymentRecorded)
          : translateKey(en.edir.contributions.penaltyFeePaymentRecorded),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<PaymentValues>
      ref={formRef}
      headerTitle={translateKey(en.edir.contributions.recordPayment)}
      headerShown={headerShown}
      // The bottom sheet handles the keyboard itself; a second avoider makes it jitter.
      keyboardAvoidingEnabled={headerShown}
      submitButtonPosition={headerShown ? "header" : "footer"}
      defaultValues={{
        amount: paymentInputAmount(obligation.outstandingAmount),
        paymentMethod: "CASH",
        paidDate: localDate(now),
        paidTime,
        externalReference: "",
        evidenceFileId: "",
      }}
      schema={paymentSchema(outstanding)}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.recordPayment)}
      loading={saving}
      disabled={saving || uploading}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <View
          style={[styles.summary, { backgroundColor: colors.surfaceVariant }]}
        >
          <View style={styles.summaryCopy}>
            <Text
              disableTranslation
              style={[
                styles.summaryEyebrow,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {i18n.t(
                translateKey(
                  isContribution
                    ? en.edir.contributions.outstandingContribution
                    : en.edir.contributions.outstandingPenaltyFee,
                ),
              )}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.summaryTitle, { color: colors.onSurface }]}
            >
              {obligation.memberName}
            </Text>
            <Text
              disableTranslation
              style={[
                styles.summaryCaption,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {i18n.t(translateKey(en.edir.contributions.dueOn), {
                date: formatDate(obligation.dueDate),
              })}
            </Text>
          </View>
          <Text
            disableTranslation
            style={[styles.summaryAmount, { color: colors.error }]}
          >
            {`${outstanding.toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`}
          </Text>
        </View>
      }
      bottomElement={
        error ? (
          <Text
            disableTranslation
            style={{ color: colors.error, paddingBottom: 12 }}
          >
            {error}
          </Text>
        ) : (
          <View style={{ height: 4 }} />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryCopy: { flex: 1, minWidth: 0, gap: 1 },
  summaryEyebrow: { fontSize: scale(11) },
  summaryTitle: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
  summaryCaption: { fontSize: scale(11) },
  summaryAmount: { fontSize: scale(16), fontFamily: "PlusJakartaSansBold" },
});
