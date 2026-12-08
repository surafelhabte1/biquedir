import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { StaticSelect } from "@/src/components/common/static-select";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQueryClient } from "@tanstack/react-query";
import type { PayoutDetail } from "../../../../../../packages/contracts/src/equb";
import { SavingPaymentMethods } from "../../../../../../packages/validation/src/equb";
import { useState } from "react";
import { View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import { payoutRecordsQueryKey, payoutRecordsPath, type PayoutScope } from "./payout-data";
import { formatMoney } from "../workspace-shared";
import { z } from "zod";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type DisbursementValues = {
  amount: string;
  paymentMethod: (typeof SavingPaymentMethods)[number];
  reference: string;
  evidence: string;
};

const paymentMethodOptions = [
  { value: "CASH", label: translateKey(en.common.cash, "common.cash") },
  { value: "MOBILE_TRANSFER", label: translateKey(en.edir.contributions.mobileTransfer) },
  { value: "BRANCH_TRANSFER", label: translateKey(en.edir.contributions.branchTransfer) },
];

function disbursementSchema(available: number) {
  return z
    .object({
      amount: z.string().regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/, translateKey(en.edir.contributions.enterAValidAmount)),
      paymentMethod: z.enum(SavingPaymentMethods),
      reference: z.string().trim().max(200),
      evidence: z.string(),
    })
    .superRefine((values, context) => {
      const amount = Number(values.amount);
      if (amount <= 0) {
        context.addIssue({ code: "custom", path: ["amount"], message: translateKey(en.edir.contributions.enterAnAmountGreaterThanZero) });
      } else if (amount > available) {
        context.addIssue({ code: "custom", path: ["amount"], message: translateKey(en.equb.payouts.theAmountExceedsWhatHasBeenCollectedAndNotPaidOut) });
      }
      if (values.paymentMethod !== "CASH" && !values.reference.trim()) {
        context.addIssue({ code: "custom", path: ["reference"], message: translateKey(en.equb.collection.enterTheTransactionReferenceForATransfer) });
      }
    });
}

export function PayoutDisbursementForm({
  scope,
  detail,
  onCancel,
  onSaved,
}: {
  scope: PayoutScope;
  detail: PayoutDetail;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const available = Math.max(
    0,
    Number(detail.collectedAmount) - Number(detail.paidAmount),
  );
  const fields: FieldConfig<DisbursementValues>[] = [
    {
      name: "amount",
      element: TextInput,
      props: {
        label: translateKey(en.edir.eventsupport.paymentAmountEtb, "edir.eventsupport.paymentAmountEtb"),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "paymentMethod",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.contributions.paymentMethod),
        placeholder: translateKey(en.equb.collection.choosePaymentMethod),
        options: paymentMethodOptions,
      },
    },
    {
      name: "reference",
      element: TextInput,
      props: {
        label: translateKey(en.edir.financialregister.transactionReference),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
      dependsOn: "paymentMethod",
      showIf: (method) => method !== "CASH",
    },
    {
      name: "evidence",
      element: EvidenceUploadField,
      props: { tenantId: scope.tenantId, onUploadingChange: setUploadingEvidence },
      dependsOn: "paymentMethod",
      showIf: (method) => method !== "CASH",
    },
  ];

  async function save(values: DisbursementValues) {
    setSaving(true);
    try {
      await apiRequest(
        `${payoutRecordsPath(scope)}/${encodeURIComponent(detail.payoutId)}/disbursements`,
        {
          method: "POST",
          data: {
            amount: values.amount,
            paymentMethod: values.paymentMethod,
            ...(values.reference.trim() ? { reference: values.reference.trim() } : {}),
            ...(values.evidence ? { evidence: values.evidence } : {}),
          },
        },
      );
      await queryClient.invalidateQueries({ queryKey: payoutRecordsQueryKey(scope) });
      Toast.show({ type: "success", text1: translateKey(en.equb.collection.paymentRecorded) });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.collection.couldNotRecordPayment),
        text2: getErrorMessage(error, translateKey(en.edir.governance.pleaseTryAgain, "edir.governance.pleaseTryAgain")),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<DisbursementValues>
      headerTitle={translateKey(en.equb.reconciliationandclosetsx.recordPayout)}
      headerShown={false}
      defaultValues={{
        amount: String(Number(available.toFixed(4))),
        paymentMethod: "CASH",
        reference: "",
        evidence: "",
      }}
      schema={disbursementSchema(available)}
      fields={fields}
      topElement={
        <View style={{ padding: 12, borderRadius: 10, backgroundColor: colors.surfaceVariant }}>
          <Text disableTranslation style={{ color: colors.onSurfaceVariant, fontSize: scale(12) }}>
            {formatMoney(String(available), detail.currency)} {translateKey(
              en.equb.payouts.collectedAndNotYetPaidOut,
            )}
          </Text>
        </View>
      }
      buttonTitle={translateKey(en.edir.contributions.recordPayment)}
      cancelButtonTitle={translateKey(en.equb.payout.back, "equb.payout.back")}
      onCancel={onCancel}
      submitButtonPosition="footer"
      loading={saving || uploadingEvidence}
      disabled={saving || uploadingEvidence}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
    />
  );
}
