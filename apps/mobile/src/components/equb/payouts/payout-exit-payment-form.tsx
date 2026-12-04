import { StaticSelect } from "@/src/components/common/static-select";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQueryClient } from "@tanstack/react-query";
import type { EqubParticipationExitSettlement } from "../../../../../../packages/contracts/src/equb";
import { SavingPaymentMethods } from "../../../../../../packages/validation/src/equb";
import { useState } from "react";
import { View } from "react-native";
import { scale } from "react-native-size-matters";
import { payoutRecordsQueryKey, payoutRecordsPath, type PayoutScope } from "./payout-data";
import { formatMoney } from "../workspace-shared";
import { z } from "zod";

type ExitPaymentValues = {
  paymentMethod: (typeof SavingPaymentMethods)[number];
  externalReference: string;
};

const methods = [
  { value: "CASH", label: "Cash" },
  { value: "MOBILE_TRANSFER", label: "Mobile transfer" },
  { value: "BRANCH_TRANSFER", label: "Branch transfer" },
];

const schema = z.object({
  paymentMethod: z.enum(SavingPaymentMethods),
  externalReference: z.string().trim().max(200),
});

export function PayoutExitPaymentForm({
  scope,
  settlement,
  onCancel,
  onSaved,
}: {
  scope: PayoutScope;
  settlement: EqubParticipationExitSettlement;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const fields: FieldConfig<ExitPaymentValues>[] = [
    {
      name: "paymentMethod",
      element: StaticSelect,
      props: {
        label: "Payment method",
        placeholder: "Choose payment method",
        options: methods,
      },
    },
    {
      name: "externalReference",
      element: TextInput,
      props: {
        label: "Reference (optional)",
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
    },
  ];

  async function save(values: ExitPaymentValues) {
    setSaving(true);
    try {
      await apiRequest(
        `${payoutRecordsPath(scope)}/exit-settlements/${encodeURIComponent(settlement.exitSettlementId)}/pay`,
        {
          method: "POST",
          data: {
            paymentMethod: values.paymentMethod,
            ...(values.externalReference.trim()
              ? { externalReference: values.externalReference.trim() }
              : {}),
          },
        },
      );
      await queryClient.invalidateQueries({ queryKey: payoutRecordsQueryKey(scope) });
      Toast.show({ type: "success", text1: "Savings return recorded" });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Could not record savings return",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<ExitPaymentValues>
      headerTitle="Return savings"
      headerShown={false}
      defaultValues={{ paymentMethod: "CASH", externalReference: "" }}
      schema={schema}
      fields={fields}
      topElement={
        <View style={{ gap: 5 }}>
          <Text disableTranslation style={{ fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" }}>
            {settlement.memberName}
          </Text>
          <Text disableTranslation style={{ fontSize: scale(11) }}>
            Position{settlement.positions.length === 1 ? "" : "s"}{" "}
            {settlement.positions.join(", ")}
          </Text>
          <Text disableTranslation style={{ fontSize: scale(17), fontFamily: "PlusJakartaSansBold" }}>
            {formatMoney(settlement.amount, settlement.currency)}
          </Text>
        </View>
      }
      buttonTitle="Confirm payment"
      cancelButtonTitle="Cancel"
      onCancel={onCancel}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
    />
  );
}
