import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateField } from "../date-field";
import { TimeField } from "../time-field";
import { PaymentMethodSegment } from "./payment-method-segment";
import { Banner, IconTile } from "@/src/components/ui/design-kit";
import { CalendarDays } from "lucide-react-native";
import {
  amount as formatAmount,
  feeTitle,
  feeVisual,
  longDate,
  periodTitle,
} from "./member-obligation-ui";
import {
  createMemberPaymentRequest,
  useInvalidateMemberContributions,
} from "./member-contribution-data";
import {
  addisDateTimeIso,
  isTransfer,
  localDate,
  localTime,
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
      className: "mb-3",
      element: TextInput,
      props: {
        label: translateKey(en.edir.contributions.amountPaidEtb),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "paymentMethod",
      className: "mb-3",
      element: PaymentMethodSegment,
      props: {
        label: translateKey(en.edir.contributions.paymentMethod),
      },
    },
    {
      name: "paidDate",
      className: "mb-3",
      element: DateField,
      props: { label: translateKey(en.edir.contributions.datePaymentWasMade) },
    },
    {
      name: "paidTime",
      className: "mb-3",
      element: TimeField,
      props: { label: translateKey(en.edir.contributions.timePaymentWasMade) },
    },
    {
      name: "externalReference",
      className: "mb-3",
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
      className: "mb-3",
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
      setError(translateKey(en.edir.contributions.reviewPaymentRequestDetails));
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
  const isContribution = obligation.type === "REGULAR_CONTRIBUTION";
  const visual = isContribution ? null : feeVisual(obligation);
  const title = isContribution ? periodTitle(obligation) : feeTitle(obligation);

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
      loading={saving}
      disabled={saving || uploading}
      onSubmit={(values) => void submit(values)}
      onSuccess={() => {}}
      onError={() => {}}
      headerShown={!bottomSheetMode}
      backInHeader={!bottomSheetMode}
      backgroundColor={colors.background}
      submitButtonPosition="footer"
      horizontalPadding={20}
      topElement={
        <View style={styles.top}>
          <View
            style={[
              styles.summary,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <IconTile
              icon={visual?.icon ?? CalendarDays}
              tone={visual?.tone ?? "primary"}
              size={36}
            />
            <View style={styles.summaryCopy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.summaryTitle, { color: colors.onSurface }]}
              >
                {title}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.summarySub, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.edir.contributions.dueOn), {
                  date: longDate(obligation.dueDate),
                })}
              </Text>
            </View>
            <View style={styles.summaryRight}>
              <Text
                disableTranslation
                style={[styles.summarySub, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.edir.contributions.toPay))}
              </Text>
              <Text
                disableTranslation
                style={[styles.summaryAmount, { color: colors.onSurface }]}
              >
                {`${formatAmount(maxAmount)} ETB`}
              </Text>
            </View>
          </View>
          <Banner
            compact
            message={i18n.t(
              translateKey(en.edir.contributions.paymentRequestGuide),
            )}
          />
        </View>
      }
      bottomElement={
        <View style={styles.bottom}>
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

const styles = StyleSheet.create({
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  top: { gap: 8, marginTop: -4 },
  summaryCopy: { flex: 1, minWidth: 0, gap: 1 },
  summaryTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  summarySub: { fontSize: scale(10.5) },
  summaryRight: { alignItems: "flex-end", gap: 1 },
  summaryAmount: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  bottom: { gap: 6, paddingTop: 4, paddingBottom: 24 },
});
