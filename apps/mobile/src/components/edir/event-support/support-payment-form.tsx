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
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { ArrowLeft } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import type { DeathEvent } from "./events-support-model";

type PaymentMethod = "CASH" | "MOBILE_TRANSFER" | "BRANCH_TRANSFER";

type SupportPaymentValues = {
  amount: string;
  paymentMethod: PaymentMethod;
  externalReference: string;
  note: string;
};

const fields: FieldConfig<SupportPaymentValues>[] = [
  {
    name: "amount",
    element: TextInput,
    props: {
      label: "Payment amount (ETB)",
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
      options: [
        { value: "CASH", label: "Cash" },
        { value: "MOBILE_TRANSFER", label: "Mobile transfer" },
        { value: "BRANCH_TRANSFER", label: "Branch transfer" },
      ],
    },
  },
  {
    name: "externalReference",
    element: TextInput,
    props: {
      label: "Transaction ID (optional)",
      mode: textInputMode.OUTLINE,
      maxLength: 200,
    },
    dependsOn: "paymentMethod",
    showIf: (value) => value !== "CASH",
  },
  {
    name: "note",
    element: TextArea,
    props: {
      label: "Note (optional)",
      mode: textInputMode.OUTLINE,
      numberOfLines: 3,
      maxLength: 1000,
    },
  },
];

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
        accessibilityLabel="Back to event details"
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
          Record support payment
        </Text>
        <Text
          disableTranslation
          className="text-sm"
          style={{ color: colors.onSurfaceVariant }}
        >
          For {event.subjectName}
        </Text>
      </View>
    </View>
  );
}

export function SupportPaymentForm({
  event,
  remainingAmount,
  onBack,
  onSubmit,
}: {
  event: DeathEvent;
  remainingAmount: number;
  onBack: () => void;
  onSubmit: (input: SupportPaymentValues) => Promise<void>;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const recordPayment = async (values: SupportPaymentValues) => {
    setError("");
    setSaving(true);
    try {
      await onSubmit(values);
      closeBottomSheet();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not record the support payment.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View className="flex-1 gap-3 px-1 pb-4">
      <FormWrapper<SupportPaymentValues>
        headerTitle="Record support payment"
        headerShown={false}
        defaultValues={{
          amount: remainingAmount.toFixed(2),
          paymentMethod: "CASH",
          externalReference: "",
          note: "",
        }}
        schema={EdirValidation.BenefitSupportCreate}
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
              Remaining support
            </Text>
            <Text
              disableTranslation
              className="text-base"
              style={{
                color: colors.onPrimaryContainer,
                fontFamily: "PlusJakartaSansSemiBold",
              }}
            >
              {remainingAmount.toFixed(2)} ETB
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
              Event reported {new Date(event.reportedAt).toLocaleDateString()}.
            </Text>
          </View>
        }
        buttonTitle="Record payment"
        cancelButtonTitle="Cancel"
        onCancel={onBack}
        submitButtonPosition="footer"
        loading={saving}
        disabled={saving || remainingAmount <= 0}
        onSubmit={(values) => void recordPayment(values)}
        onSuccess={() => {}}
        onError={() => {}}
      />
    </View>
  );
}
