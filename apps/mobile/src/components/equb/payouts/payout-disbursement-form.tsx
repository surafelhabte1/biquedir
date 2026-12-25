import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import Button from "@/src/components/ui/button";
import {
  AmountInput,
  BoxInput,
  FieldError,
  FieldLabel,
  PaymentMethodSegment,
} from "../collection/collection-payment-form";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQueryClient } from "@tanstack/react-query";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import type { PayoutDetail } from "../../../../../../packages/contracts/src/equb";
import { SavingPaymentMethods } from "../../../../../../packages/validation/src/equb";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  payoutRecordsQueryKey,
  payoutRecordsPath,
  type PayoutScope,
} from "./payout-data";
import { z } from "zod";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";

type DisbursementValues = {
  amount: string;
  paymentMethod: (typeof SavingPaymentMethods)[number];
  reference: string;
  evidence: string;
};

// Segment labels are translation keys; the segment's Text translates them.
const paymentMethodOptions = [
  {
    value: "MOBILE_TRANSFER",
    label: translateKey(en.edir.contributions.mobileTransfer),
  },
  { value: "CASH", label: translateKey(en.common.cash, "common.cash") },
  {
    value: "BRANCH_TRANSFER",
    label: translateKey(en.edir.contributions.branchTransfer),
  },
];

function disbursementSchema(available: number) {
  return z
    .object({
      amount: z
        .string()
        .regex(
          /^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/,
          translateKey(en.edir.contributions.enterAValidAmount),
        ),
      paymentMethod: z.enum(SavingPaymentMethods),
      reference: z.string().trim().max(200),
      evidence: z.string(),
    })
    .superRefine((values, context) => {
      const amount = Number(values.amount);
      if (amount <= 0) {
        context.addIssue({
          code: "custom",
          path: ["amount"],
          message: translateKey(
            en.edir.contributions.enterAnAmountGreaterThanZero,
          ),
        });
      } else if (amount > available) {
        context.addIssue({
          code: "custom",
          path: ["amount"],
          message: translateKey(
            en.equb.payouts.theAmountExceedsWhatHasBeenCollectedAndNotPaidOut,
          ),
        });
      }
      if (values.paymentMethod !== "CASH" && !values.reference.trim()) {
        context.addIssue({
          code: "custom",
          path: ["reference"],
          message: translateKey(
            en.equb.collection.enterTheTransactionReferenceForATransfer,
          ),
        });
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
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const available = Math.max(
    0,
    Number(detail.collectedAmount) - Number(detail.paidAmount),
  );
  const fullAmount = String(Number(available.toFixed(4)));
  const { control, handleSubmit, setValue, watch } =
    useForm<DisbursementValues>({
      resolver: zodResolver(disbursementSchema(available)),
      defaultValues: {
        amount: fullAmount,
        paymentMethod: "CASH",
        reference: "",
        evidence: "",
      },
    });
  const isTransfer = watch("paymentMethod") !== "CASH";
  const busy = saving || uploadingEvidence;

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
            ...(values.reference.trim()
              ? { reference: values.reference.trim() }
              : {}),
            ...(values.evidence ? { evidence: values.evidence } : {}),
          },
        },
      );
      await queryClient.invalidateQueries({
        queryKey: payoutRecordsQueryKey(scope),
      });
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.collection.paymentRecorded),
      });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.collection.couldNotRecordPayment),
        text2: getErrorMessage(
          error,
          translateKey(
            en.edir.governance.pleaseTryAgain,
            "edir.governance.pleaseTryAgain",
          ),
        ),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="amount"
        render={({ field, fieldState }) => (
          <View>
            <FieldLabel>
              {i18n.t(translateKey(en.edir.eventsupport.paymentAmount))}
            </FieldLabel>
            <AmountInput
              value={field.value}
              onChangeText={field.onChange}
              currency={detail.currency}
              fullLabel={i18n.t(translateKey(en.equb.payouts.max))}
              onFull={() =>
                setValue("amount", fullAmount, { shouldValidate: true })
              }
              error={Boolean(fieldState.error)}
            />
            <FieldError message={fieldState.error?.message} />
          </View>
        )}
      />

      <Controller
        control={control}
        name="paymentMethod"
        render={({ field, fieldState }) => (
          <PaymentMethodSegment
            label={i18n.t(translateKey(en.edir.contributions.paymentMethod))}
            options={paymentMethodOptions}
            value={field.value}
            onChangeText={field.onChange}
            errorMessage={fieldState.error?.message}
          />
        )}
      />

      {isTransfer ? (
        <Controller
          control={control}
          name="reference"
          render={({ field, fieldState }) => (
            <View>
              <FieldLabel>
                {i18n.t(
                  translateKey(en.edir.financialregister.transactionReference),
                )}
              </FieldLabel>
              <BoxInput
                value={field.value}
                onChangeText={field.onChange}
                maxLength={200}
                error={Boolean(fieldState.error)}
              />
              <FieldError message={fieldState.error?.message} />
            </View>
          )}
        />
      ) : null}

      {isTransfer ? (
        <Controller
          control={control}
          name="evidence"
          render={({ field, fieldState }) => (
            <EvidenceUploadField
              tenantId={scope.tenantId}
              onUploadingChange={setUploadingEvidence}
              value={field.value}
              onChangeText={field.onChange}
              error={Boolean(fieldState.error)}
              errorMessage={fieldState.error?.message}
            />
          )}
        />
      ) : null}

      <View style={styles.footer}>
        <Button
          title={translateKey(en.edir.contributions.recordPayment)}
          onPress={handleSubmit((values) => void save(values))}
          loading={busy}
          disabled={busy}
          style={styles.footerButton}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: 14,
    paddingTop: 4,
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 2,
  },
  footerButton: {
    flex: 1,
    marginBottom: 0,
  },
});
