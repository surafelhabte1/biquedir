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
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type ExitPaymentValues = {
  paymentMethod: (typeof SavingPaymentMethods)[number];
  externalReference: string;
};

const methods = [
  { value: "CASH", label: translateKey(en.common.cash, "common.cash") },
  { value: "MOBILE_TRANSFER", label: translateKey(en.edir.contributions.mobileTransfer) },
  { value: "BRANCH_TRANSFER", label: translateKey(en.edir.contributions.branchTransfer) },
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
        label: translateKey(en.edir.contributions.paymentMethod),
        placeholder: translateKey(en.equb.collection.choosePaymentMethod),
        options: methods,
      },
    },
    {
      name: "externalReference",
      element: TextInput,
      props: {
        label: translateKey(en.equb.payouts.referenceOptional),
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
      Toast.show({ type: "success", text1: translateKey(en.equb.payouts.savingsReturnRecorded) });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.payouts.couldNotRecordSavingsReturn),
        text2: getErrorMessage(error, translateKey(en.edir.governance.pleaseTryAgain, "edir.governance.pleaseTryAgain")),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<ExitPaymentValues>
      headerTitle={translateKey(en.equb.payouts.returnSavings)}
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
            {translateKey(en.equb.payouts.position, "equb.payouts.position")}{settlement.positions.length === 1 ? "" : "s"}{" "}
            {settlement.positions.join(", ")}
          </Text>
          <Text disableTranslation style={{ fontSize: scale(17), fontFamily: "PlusJakartaSansBold" }}>
            {formatMoney(settlement.amount, settlement.currency)}
          </Text>
        </View>
      }
      buttonTitle={translateKey(en.equb.payouts.confirmPayment)}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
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
