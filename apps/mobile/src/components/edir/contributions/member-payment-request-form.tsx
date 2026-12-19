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
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateField } from "../date-field";
import { TimeField } from "../time-field";
import {
  createMemberPaymentRequest,
  useInvalidateMemberContributions,
} from "./member-contribution-data";
import {
  addisDateTimeIso,
  evidenceHint,
  formatDate,
  formatEtb,
  isTransfer,
  localDate,
  localTime,
  paymentMethodOptions,
  type Obligation,
  type PaymentMethod,
} from "./types";

type RequestValues = {
  amount: string;
  paymentMethod: PaymentMethod;
  paidDate: string;
  paidTime: string;
  externalReference: string;
  memberNote: string;
  evidenceFileId: string;
};

function requestSchema(maxAmount: number) {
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
          (value) => Number(value) <= maxAmount,
          translateKey(en.edir.contributions.paymentExceedsAvailableBalance),
        ),
      paymentMethod: z.enum(["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"]),
      paidDate: z
        .string()
        .min(
          1,
          translateKey(en.edir.contributions.chooseTheDateThePaymentWasMade),
        ),
      paidTime: z
        .string()
        .regex(
          /^([01]\d|2[0-3]):[0-5]\d$/,
          translateKey(en.edir.contributions.chooseATime),
        ),
      externalReference: z.string().trim().max(200),
      memberNote: z.string().trim().max(1000),
      evidenceFileId: z.string(),
    })
    .superRefine((values, context) => {
      const paidAt = addisDateTimeIso(values.paidDate, values.paidTime);
      if (paidAt && Date.parse(paidAt) > Date.now()) {
        context.addIssue({
          code: "custom",
          path: ["paidDate"],
          message: translateKey(
            en.edir.contributions.thePaymentCannotBeReportedInTheFuture,
          ),
        });
      }
    });
}

export function MemberPaymentRequestForm({
  tenantId,
  obligation,
  maxAmount,
  onDone,
  bottomSheetMode = false,
}: {
  tenantId: string;
  obligation: Obligation;
  maxAmount: number;
  onDone: () => void;
  bottomSheetMode?: boolean;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const invalidate = useInvalidateMemberContributions(tenantId);
  const fields: FieldConfig<RequestValues>[] = [
    {
      name: "amount",
      element: TextInput,
      props: {
        label: translateKey(en.edir.contributions.amountPaidEtb),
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
      props: { label: translateKey(en.edir.contributions.datePaymentWasMade) },
    },
    {
      name: "paidTime",
      element: TimeField,
      props: { label: translateKey(en.edir.contributions.timePaymentWasMade) },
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
      props: { tenantId, onUploadingChange: setUploading },
    },
    {
      name: "memberNote",
      element: TextInput,
      props: {
        label: translateKey(en.edir.contributions.noteForAdministrator),
        placeholder: translateKey(en.edir.contributions.addPaymentDetails),
        mode: textInputMode.OUTLINE,
        multiline: true,
        maxLength: 1000,
      },
    },
  ];

  async function submit(values: RequestValues) {
    setError("");
    const paidAt = addisDateTimeIso(values.paidDate, values.paidTime);
    const payload = {
      obligationId: obligation.obligationId,
      amount: values.amount.trim(),
      paymentMethod: values.paymentMethod,
      paidAt,
      externalReference: isTransfer(values.paymentMethod)
        ? values.externalReference.trim()
        : "",
      ...(isTransfer(values.paymentMethod) && values.evidenceFileId
        ? { evidenceFileId: values.evidenceFileId }
        : {}),
      memberNote: values.memberNote.trim(),
    };
    const parsed = EdirValidation.MemberPaymentRequestCreate.safeParse(payload);
    if (!parsed.success) {
      setError(
        translateKey(en.edir.contributions.reviewPaymentRequestDetails),
      );
      return;
    }

    setSaving(true);
    try {
      await createMemberPaymentRequest(tenantId, parsed.data);
      Toast.show({
        type: "success",
        text1: translateKey(en.edir.contributions.paymentRequestSubmitted),
      });
      await invalidate();
      onDone();
    } catch {
      const message = translateKey(
        en.edir.contributions.couldNotSubmitPaymentRequest,
      );
      setError(message);
      Toast.show({ type: "error", text1: message });
    } finally {
      setSaving(false);
    }
  }

  const now = new Date();
  const hints = paymentMethodOptions
    .map((option) => {
      const hint = evidenceHint(option.value);
      return hint ? `${i18n.t(option.label)}: ${i18n.t(hint)}` : null;
    })
    .filter(Boolean);

  return (
    <FormWrapper<RequestValues>
      headerTitle={translateKey(en.edir.contributions.requestPayment)}
      defaultValues={{
        amount: maxAmount.toFixed(2),
        paymentMethod: "CASH",
        paidDate: localDate(now),
        paidTime: localTime(now),
        externalReference: "",
        memberNote: "",
        evidenceFileId: "",
      }}
      schema={requestSchema(maxAmount)}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.submitPaymentRequest)}
      onCancel={bottomSheetMode ? onDone : undefined}
      loading={saving}
      disabled={saving || uploading}
      onSubmit={(values) => void submit(values)}
      onSuccess={() => {}}
      onError={() => {}}
      headerShown={!bottomSheetMode}
      submitButtonPosition={bottomSheetMode ? "footer" : "header"}
      topElement={
        <View
          style={{
            borderRadius: 12,
            padding: 12,
            gap: 5,
            backgroundColor: colors.surfaceVariant,
          }}
        >
          <Text
            disableTranslation
            style={{ color: colors.onSurface, fontFamily: "PlusJakartaSansSemiBold" }}
          >
            {obligation.workspaceName
              ? `${obligation.workspaceName} · ${obligation.memberName}`
              : obligation.memberName}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(en.edir.contributions.dueDate)}{" "}
            {formatDate(obligation.dueDate)} ·{" "}
            {translateKey(en.edir.contributions.availableToReport)}{" "}
            {formatEtb(maxAmount)}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(
              en.edir.contributions.paymentRequestHelpText,
            )}
          </Text>
        </View>
      }
      bottomElement={
        <View style={{ gap: 8, paddingBottom: 24 }}>
          {hints.length ? (
            <Text
              disableTranslation
              style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
            >
              {hints.join("\n")}
            </Text>
          ) : null}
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
