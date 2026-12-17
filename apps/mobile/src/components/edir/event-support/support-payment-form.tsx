import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { ArrowLeft } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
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

export function SupportPaymentHeader({
  event,
  onBack,
}: {
  event: DeathEvent;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-center gap-3 px-1">
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translateKey(
          en.edir.eventsupport.backToEventDetails,
        )}
        onPress={onBack}
        className="h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.surfaceVariant }}
      >
        <ArrowLeft size={20} color={colors.onSurface} />
      </TouchableOpacity>
      <View className="flex-1">
        <Text
          disableTranslation
          className="text-base"
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {translateKey(en.edir.eventsupport.recordSupportPayment)}
        </Text>
        <Text
          disableTranslation
          className="text-sm"
          style={{ color: colors.onSurfaceVariant }}
        >
          {translateKey(en.edir.eventsupport.for, "edir.eventsupport.for")}{" "}
          {event.subjectName}
        </Text>
      </View>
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
  });
  const fields: FieldConfig<SupportPaymentValues>[] = [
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
      name: "paymentMethod",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.contributions.paymentMethod),
        placeholder: translateKey(en.edir.contributions.selectAPaymentMethod),
        headerTitle: translateKey(en.edir.contributions.selectPaymentMethod),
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
      name: "externalReference",
      element: TextInput,
      props: {
        label: translateKey(en.edir.contributions.transactionIdOptional),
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
    <View className="flex-1 gap-3 px-1 pb-4">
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
            className="flex-row items-center justify-between rounded-2xl p-4"
            style={{ backgroundColor: colors.primaryContainer }}
          >
            <Text
              disableTranslation
              className="text-sm"
              style={{ color: colors.onPrimaryContainer }}
            >
              {translateKey(en.edir.eventsupport.remainingSupport)}
            </Text>
            <Text
              disableTranslation
              className="text-base"
              style={{
                color: colors.onPrimaryContainer,
                fontFamily: "PlusJakartaSansSemiBold",
              }}
            >
              {remainingAmount.toFixed(2)} {translateKey(en.common.etb)}
            </Text>
          </View>
        }
        bottomElement={
          <View className="gap-2">
            {error ? (
              <Text disableTranslation style={{ color: colors.error }}>
                {error}
              </Text>
            ) : null}
            <Text
              disableTranslation
              className="text-xs"
              style={{ color: colors.onSurfaceVariant }}
            >
              {translateKey(en.edir.eventsupport.eventReported)}{" "}
              {new Date(event.reportedAt).toLocaleDateString()}.
            </Text>
          </View>
        }
        buttonTitle={translateKey(en.edir.contributions.recordPayment)}
        cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
        onCancel={onBack}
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
