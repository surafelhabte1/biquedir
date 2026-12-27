import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import i18n from "@/i18n";
import { PaymentMethodSegment } from "../../equb/collection/collection-payment-form";
import { useTheme } from "react-native-paper";
import { z } from "zod";
import { getErrorMessage } from "@/src/utils/error-message";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import type { DeathEvent } from "./events-support-model";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type PaymentMethod = "CASH" | "MOBILE_TRANSFER" | "BRANCH_TRANSFER";

type SupportPaymentValues = {
  amount: string;
  paymentMethod: PaymentMethod;
  externalReference: string;
  note: string;
  evidenceFileId: string;
};

type SupportPaymentPayload = z.infer<
  typeof EdirValidation.BenefitSupportCreate
>;

export function SupportPaymentHeader(_props: { event: DeathEvent }) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-center gap-2 px-1">
      <Text
        disableTranslation
        numberOfLines={1}
        style={{
          flex: 1,
          fontSize: scale(14),
          color: colors.onSurface,
          fontFamily: "PlusJakartaSansBold",
        }}
      >
        {translateKey(en.edir.eventsupport.recordSupportPayment)}
      </Text>
    </View>
  );
}

export function SupportPaymentForm({
  event,
  tenantId,
  remainingAmount,
  onBack,
  onSubmit,
}: {
  event: DeathEvent;
  tenantId: string;
  remainingAmount: number;
  onBack: () => void;
  onSubmit: (input: SupportPaymentPayload) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [evidenceUploading, setEvidenceUploading] = useState(false);
  const formSchema = EdirValidation.BenefitSupportCreate.extend({
    evidenceFileId: z.union([z.literal(""), z.uuid()]).optional(),
  }).superRefine((values, context) => {
    const amount = Number(values.amount);
    if (
      Number.isFinite(amount) &&
      Math.round(amount * 100) > Math.round(remainingAmount * 100)
    ) {
      context.addIssue({
        code: "custom",
        path: ["amount"],
        message: translateKey(
          en.edir.eventsupport.amountExceedsRemainingSupport,
        ),
      });
    }
    if (values.paymentMethod !== "CASH" && !values.externalReference?.trim()) {
      context.addIssue({
        code: "custom",
        path: ["externalReference"],
        message: translateKey(
          en.edir.eventsupport.detail.transactionNumberRequired,
        ),
      });
    }
  });
  const fields: FieldConfig<SupportPaymentValues>[] = [
    {
      name: "paymentMethod",
      element: PaymentMethodSegment,
      props: {
        label: translateKey(en.edir.contributions.paymentMethod),
        options: [
          {
            value: "CASH",
            label: translateKey(
              en.edir.contributions.cash,
              "edir.contributions.cash",
            ),
          },
          {
            value: "MOBILE_TRANSFER",
            label: translateKey(en.edir.contributions.mobileTransfer),
          },
          {
            value: "BRANCH_TRANSFER",
            label: translateKey(en.edir.contributions.branchTransfer),
          },
        ],
      },
    },
    {
      name: "amount",
      element: TextInput,
      props: {
        label: translateKey(en.edir.paymentAmountETB),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
        bottomSheetInput: true,
      },
    },
    {
      name: "externalReference",
      element: TextInput,
      props: {
        label: translateKey(en.edir.eventsupport.transactionNumber),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
        bottomSheetInput: true,
      },
      dependsOn: "paymentMethod",
      showIf: (value) => value !== "CASH",
    },
    {
      name: "evidenceFileId",
      element: EvidenceUploadField,
      props: {
        tenantId,
        label: translateKey(en.common.evidence),
        hint: translateKey(en.evidence.screenshotOfTheTransfer),
        onUploadingChange: setEvidenceUploading,
      },
      dependsOn: "paymentMethod",
      showIf: (value) => value !== "CASH",
    },
    {
      name: "note",
      element: TextArea,
      props: {
        label: translateKey(en.edir.eventsupport.noteOptional),
        mode: textInputMode.OUTLINE,
        numberOfLines: 3,
        maxLength: 1000,
        bottomSheetInput: false,
      },
    },
  ];

  const recordPayment = async (values: SupportPaymentValues) => {
    setError("");
    const { evidenceFileId, ...fields } = values;
    const parsed = EdirValidation.BenefitSupportCreate.safeParse({
      ...fields,
      ...(evidenceFileId ? { evidenceFileId } : {}),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          translateKey(en.edir.eventsupport.couldNotRecordTheSupportPayment),
      );
      return;
    }

    setSaving(true);
    try {
      await onSubmit(parsed.data);
      closeBottomSheet();
    } catch (submitError) {
      setError(
        getErrorMessage(
          submitError,
          translateKey(en.edir.eventsupport.couldNotRecordTheSupportPayment),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1">
      <FormWrapper<SupportPaymentValues>
        headerTitle={translateKey(en.edir.eventsupport.recordSupportPayment)}
        headerShown={false}
        keyboardAvoidingEnabled={false}
        defaultValues={{
          amount: remainingAmount.toFixed(2),
          paymentMethod: "CASH",
          externalReference: "",
          note: "",
          evidenceFileId: "",
        }}
        schema={formSchema}
        fields={fields}
        topElement={
          <View
            style={[
              paymentStyles.summary,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <View style={paymentStyles.summaryCopy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[paymentStyles.meta, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(
                  translateKey(en.edir.eventsupport.detail.forHousehold),
                  {
                    household:
                      event.householdNameWhenRecorded ??
                      event.memberName ??
                      event.subjectName,
                  },
                )}
              </Text>
              <Text
                disableTranslation
                style={[paymentStyles.title, { color: colors.onSurface }]}
              >
                {translateKey(en.edir.eventsupport.remainingSupport)}
              </Text>
            </View>
            <Text
              disableTranslation
              style={[paymentStyles.amount, { color: colors.primary }]}
            >
              {i18n.t(
                translateKey(en.edir.eventsupport.detail.remainingAmountValue),
                {
                  amount: remainingAmount.toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  }),
                },
              )}
            </Text>
          </View>
        }
        bottomElement={
          error ? (
            <Text
              disableTranslation
              style={[paymentStyles.meta, { color: colors.error }]}
            >
              {error}
            </Text>
          ) : undefined
        }
        buttonTitle={translateKey(en.edir.contributions.recordPayment)}
        submitButtonPosition="footer"
        loading={saving}
        disabled={saving || evidenceUploading || remainingAmount <= 0}
        onSubmit={(values) => void recordPayment(values)}
        onSuccess={() => {}}
        onError={() => {}}
      />
    </View>
  );
}

const paymentStyles = StyleSheet.create({
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  summaryCopy: { flex: 1, minWidth: 0, gap: 1 },
  meta: { fontSize: scale(10.5) },
  title: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  amount: { fontSize: scale(16), fontFamily: "PlusJakartaSansBold" },
});
