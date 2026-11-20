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
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateField } from "../date-field";
import { TimeField } from "../time-field";
import {
  recordContributionPayment,
  type ContributionScope,
} from "./contribution-data";
import {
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

type PaymentValues = {
  amount: string;
  paymentMethod: PaymentMethod;
  paidDate: string;
  paidTime: string;
  externalReference: string;
  evidenceFileId: string;
};

const paidAtIso = (date: string, time: string) => {
  const value = new Date(`${date}T${time}:00`);
  return Number.isNaN(value.getTime()) ? "" : value.toISOString();
};

function paymentSchema(outstanding: number) {
  return z
    .object({
      amount: z
        .string()
        .trim()
        .regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/, "Enter a valid amount.")
        .refine((value) => Number(value) > 0, "Enter an amount greater than zero.")
        .refine(
          (value) => Number(value) <= outstanding,
          `The payment cannot exceed the outstanding balance (${formatEtb(outstanding)}).`,
        ),
      paymentMethod: z.enum(["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"]),
      paidDate: z.string().min(1, "Choose the date the payment was received."),
      paidTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choose a time."),
      externalReference: z.string().trim().max(200),
      evidenceFileId: z.string(),
    })
    .superRefine((values, context) => {
      const paidAt = paidAtIso(values.paidDate, values.paidTime);
      if (paidAt && Date.parse(paidAt) > Date.now()) {
        context.addIssue({
          code: "custom",
          path: ["paidDate"],
          message: "The payment cannot be received in the future.",
        });
      }
    });
}

export function RecordPaymentForm({
  scope,
  obligation,
  onDone,
}: {
  scope: ContributionScope;
  obligation: Obligation;
  onDone: () => Promise<void>;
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
        label: "Amount received (ETB)",
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "paymentMethod",
      element: StaticSelect,
      props: {
        label: "Payment method",
        placeholder: "Select a payment method",
        headerTitle: "Select payment method",
        options: paymentMethodOptions,
      },
    },
    {
      name: "paidDate",
      element: DateField,
      props: { label: "Received on" },
    },
    {
      name: "paidTime",
      element: TimeField,
      props: { label: "Received at" },
    },
    {
      name: "externalReference",
      element: TextInput,
      dependsOn: "paymentMethod",
      showIf: (method) => isTransfer(String(method)),
      props: {
        label: "Transaction ID (optional)",
        placeholder: "e.g. TXN-123456",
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
      paidAt: paidAtIso(values.paidDate, values.paidTime),
      externalReference: transfer ? values.externalReference.trim() : "",
      ...(transfer && values.evidenceFileId
        ? { evidenceFileId: values.evidenceFileId }
        : {}),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Review the payment details.");
      return;
    }
    setSaving(true);
    try {
      await recordContributionPayment(scope, parsed.data);
      Toast.show({
        type: "success",
        text1: isContribution
          ? "Contribution payment recorded."
          : "Penalty Fee payment recorded.",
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
      headerTitle="Record payment"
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
      buttonTitle="Record payment"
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
          <Text disableTranslation style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
            {isContribution ? "Outstanding contribution" : "Outstanding Penalty Fee"}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurface, fontFamily: "PlusJakartaSansSemiBold", fontSize: scale(13) }}
          >
            {obligation.memberName} · #{obligation.memberNumber}
          </Text>
          <Text disableTranslation style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
            Due {formatDate(obligation.dueDate)} · Balance {formatEtb(outstanding)}
          </Text>
          <Text disableTranslation style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}>
            Enter any amount up to the balance. You can record the rest later.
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
      return hint ? `${option.label}: ${hint}` : null;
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
