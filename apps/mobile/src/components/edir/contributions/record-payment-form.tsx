import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { StaticSelect } from "@/src/components/common/static-select";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import i18n from "@/i18n";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateField } from "../date-field";
import { TimeField } from "../time-field";
import {
  recordContributionPayment,
  type ContributionScope,
} from "./contribution-data";
import {
  addisDateTimeIso,
  evidenceHint,
  formatDate,
  formatEtb,
  isTransfer,
  localDate,
  localTime,
  paymentInputAmount,
  paymentMethodOptions,
  type Obligation,
  type PaymentMethod,
} from "./types";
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
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.contributions.paymentMethod),
        placeholder: translateKey(en.edir.contributions.selectAPaymentMethod),
        headerTitle: translateKey(en.edir.contributions.selectPaymentMethod),
        options: paymentMethodOptions,
      },
    },
    {
      name: "paidDate",
      element: DateField,
      props: { label: translateKey(en.edir.contributions.receivedOn) },
    },
    {
      name: "paidTime",
      element: TimeField,
      props: { label: translateKey(en.edir.contributions.receivedAt) },
    },
    {
      name: "externalReference",
      element: TextInput,
      dependsOn: "paymentMethod",
      showIf: (method) => isTransfer(String(method)),
      props: {
        label: translateKey(en.edir.contributions.transactionIdOptional),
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
          ? translateKey(
              en.edir.contributions.contributionPaymentRecorded,
            )
          : translateKey(en.edir.contributions.penaltyFeePaymentRecorded),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  const now = new Date();

  return (
    <FormWrapper<PaymentValues>
      headerTitle={translateKey(en.edir.contributions.recordPayment)}
      headerShown={headerShown}
      submitButtonPosition={headerShown ? "header" : "footer"}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
      onCancel={onCancel}
      defaultValues={{
        amount: paymentInputAmount(obligation.outstandingAmount),
        paymentMethod: "CASH",
        paidDate: localDate(now),
        paidTime: localTime(now),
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
          style={{
            borderRadius: 12,
            padding: 12,
            gap: 2,
            backgroundColor: colors.surfaceVariant,
          }}
        >
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {isContribution
              ? translateKey(en.edir.contributions.outstandingContribution)
              : translateKey(en.edir.contributions.outstandingPenaltyFee)}
          </Text>
          <Text
            disableTranslation
            style={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSansSemiBold",
              fontSize: scale(13),
            }}
          >
            {obligation.memberName} · #{obligation.memberNumber}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(en.edir.contributions.due, "edir.contributions.due")}{" "}
            {formatDate(obligation.dueDate)}{" "}
            {translateKey(en.edir.contributions.balance)}{" "}
            {formatEtb(outstanding)}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(
              en.edir.contributions
                .enterAnyAmountUpToTheBalanceYouCanRecordTheRestLater,
            )}
          </Text>
        </View>
      }
      bottomElement={
        <View style={{ gap: 6, paddingBottom: 24 }}>
          <PaymentMethodHint />
          {error ? (
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          ) : null}
        </View>
      }
    />
  );
}

// Static reminder of what evidence each transfer channel expects.
function PaymentMethodHint() {
  const { colors } = useTheme();
  const hints = paymentMethodOptions
    .map((option) => {
      const hint = evidenceHint(option.value);
      return hint ? `${i18n.t(option.label)}: ${i18n.t(hint)}` : null;
    })
    .filter(Boolean);
  return (
    <Text
      disableTranslation
      style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
    >
      {hints.join("\n")}
    </Text>
  );
}
