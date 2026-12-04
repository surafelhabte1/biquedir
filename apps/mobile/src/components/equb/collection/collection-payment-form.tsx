import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { DateField as BaseDateField } from "@/src/components/edir/date-field";
import { CheckboxField } from "@/src/components/edir/checkbox-field";
import { textInputMode, TextInput } from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { useQueryClient } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { useState } from "react";
import { z } from "zod";
import { View } from "react-native";
import {
  SavingPaymentMethods,
  paymentMethodNeedsReference,
} from "../../../../../../packages/validation/src/equb";
import type {
  EqubCollectionCellDetail,
  EqubRoundMemberRow,
} from "../../../../../../packages/contracts/src/equb";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { workspacePath } from "../workspace-data";
import { formatMoney } from "../workspace-shared";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";

type PaymentFormValues = {
  amount: string;
  paymentMethod: (typeof SavingPaymentMethods)[number];
  paidAt: string;
  externalReference: string;
  evidenceFileId: string;
};

function currentPaymentDate() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function DateField(props: ComponentProps<typeof BaseDateField>) {
  return (
    <BaseDateField {...props} value={props.value || currentPaymentDate()} />
  );
}

function paymentSchema(maxAmount: number, hasSelectedPenalty: boolean) {
  return z
    .object({
      amount: z
        .string()
        .regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/)
        .refine((value) => Number(value) >= 0, "Enter a valid payment amount."),
      paymentMethod: z.enum(SavingPaymentMethods),
      paidAt: z.string(),
      externalReference: z.string().trim().max(200),
      evidenceFileId: z.string(),
    })
    .superRefine((values, context) => {
      if (Number(values.amount) <= 0 && !hasSelectedPenalty) {
        context.addIssue({
          code: "custom",
          path: ["amount"],
          message: "Enter an amount or select a penalty to settle.",
        });
      }
      if (Number(values.amount) > maxAmount) {
        context.addIssue({
          code: "custom",
          path: ["amount"],
          message: "The payment cannot exceed the outstanding amount.",
        });
      }
      if (
        paymentMethodNeedsReference(values.paymentMethod) &&
        !values.externalReference
      ) {
        context.addIssue({
          code: "custom",
          path: ["externalReference"],
          message: "Enter the transaction reference for a transfer.",
        });
      }
      if (paymentMethodNeedsReference(values.paymentMethod)) {
        if (values.paidAt && !z.iso.date().safeParse(values.paidAt).success) {
          context.addIssue({
            code: "custom",
            path: ["paidAt"],
            message: "Choose the payment date.",
          });
        }
        if (
          values.evidenceFileId &&
          !z.uuid().safeParse(values.evidenceFileId).success
        ) {
          context.addIssue({
            code: "custom",
            path: ["evidenceFileId"],
            message: "Choose a valid evidence document.",
          });
        }
      }
    });
}

export function CollectionPaymentForm({
  tenantId,
  workspaceId,
  cycleId,
  member,
  details,
  methods,
  onCancel,
  onSaved,
}: {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  member: EqubRoundMemberRow;
  details: EqubCollectionCellDetail[];
  methods: string[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [selectedPenaltyIds, setSelectedPenaltyIds] = useState<string[]>([]);
  const maxAmount = details.reduce(
    (sum, detail) => sum + Number(detail.outstandingAmount),
    0,
  );
  const collectionPaymentSettled =
    details.length > 0 && details.every((detail) => detail.status === "PAID");
  const unpaidPenalties = [
    ...new Map(
      details
        .flatMap((detail) => detail.penalties)
        .map((penalty) => [penalty.savingPenaltyId, penalty]),
    ).values(),
  ].filter((penalty) => Number(penalty.outstandingAmount) > 0);
  const availableMethods = SavingPaymentMethods.filter((method) =>
    methods.includes(method),
  );
  const options = (
    availableMethods.length ? availableMethods : SavingPaymentMethods
  ).map((method) => ({
    value: method,
    label:
      method === "MOBILE_TRANSFER"
        ? "Mobile transfer"
        : method === "BRANCH_TRANSFER"
          ? "Branch transfer"
          : "Cash",
  }));
  const fields: FieldConfig<PaymentFormValues>[] = [
    ...(!collectionPaymentSettled
      ? [
          {
            name: "amount" as const,
            element: TextInput,
            props: {
              label: "Payment amount",
              mode: textInputMode.OUTLINE,
              keyboardType: "decimal-pad",
            },
          },
        ]
      : []),
    {
      name: "paymentMethod",
      element: StaticSelect,
      props: {
        label: "Payment method",
        placeholder: "Choose payment method",
        options,
      },
    },
    {
      name: "paidAt",
      element: DateField,
      props: { label: "Payment date" },
      dependsOn: "paymentMethod",
      showIf: (method) => method !== "CASH",
    },
    {
      name: "externalReference",
      element: TextInput,
      props: {
        label: "Transaction reference",
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
      dependsOn: "paymentMethod",
      showIf: (method) => method !== "CASH",
    },
    {
      name: "evidenceFileId",
      element: EvidenceUploadField,
      props: { tenantId, onUploadingChange: setUploadingEvidence },
      dependsOn: "paymentMethod",
      showIf: (method) => method !== "CASH",
    },
  ];

  async function save(values: PaymentFormValues) {
    if (!member.cycleParticipationIds.length) {
      Toast.show({
        type: "error",
        text1: "Could not record payment",
        text2: "No cycle participation is linked to this member.",
      });
      return;
    }
    setSaving(true);
    try {
      let remaining = Number(values.amount);
      const allocations: Array<{ obligationId: string; amount: string }> = [];
      for (const detail of details) {
        if (remaining <= 0) break;
        const outstanding = Number(detail.outstandingAmount);
        const amount = Math.min(outstanding, remaining);
        if (amount <= 0) continue;
        allocations.push({
          obligationId: detail.obligationId,
          amount: String(Number(amount.toFixed(4))),
        });
        remaining -= amount;
      }
      if (remaining > 0.0001) {
        throw new Error("The payment amount exceeds the outstanding balance.");
      }
      for (const penalty of unpaidPenalties) {
        if (selectedPenaltyIds.includes(penalty.savingPenaltyId)) {
          allocations.push({
            obligationId: penalty.savingPenaltyId,
            amount: penalty.outstandingAmount,
          });
        }
      }
      if (!allocations.length) {
        throw new Error("Enter an amount or select a penalty to settle.");
      }

      await apiRequest(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/payments`,
        {
          method: "POST",
          data: {
            cycleParticipationId: member.cycleParticipationIds[0],
            paymentMethod: values.paymentMethod,
            ...(values.externalReference
              ? { externalReference: values.externalReference }
              : {}),
            paidAt: values.paidAt || currentPaymentDate(),
            ...(values.evidenceFileId
              ? { evidenceFileId: values.evidenceFileId }
              : {}),
            allocations,
          },
        },
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["equb-collection", tenantId, workspaceId, cycleId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["equb-collection-member", tenantId, workspaceId, cycleId],
        }),
      ]);
      Toast.show({ type: "success", text1: "Payment recorded" });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Could not record payment",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setSaving(false);
    }
  }

  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, padding: 0, backgroundColor: colors.background }}>
      <FormWrapper<PaymentFormValues>
        headerTitle="Add payment"
        headerShown={false}
        defaultValues={{
          amount: String(Number(maxAmount.toFixed(4))),
          paymentMethod: availableMethods[0] ?? "CASH",
          paidAt: currentPaymentDate(),
          externalReference: "",
          evidenceFileId: "",
        }}
        schema={paymentSchema(maxAmount, unpaidPenalties.length > 0)}
        fields={fields}
        topElement={
          <View
            style={{
              gap: 6,
              backgroundColor: colors.surfaceVariant,
              borderColor: colors.outlineVariant,
              borderWidth: 1,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderRadius: 12,
            }}
          >
            <Text
              disableTranslation
              style={{
                color: colors.onSurfaceVariant,
                fontSize: scale(12),
                lineHeight: scale(17),
              }}
            >
              {collectionPaymentSettled
                ? "The collection payment is settled. Select any outstanding penalties being paid."
                : "Enter the amount received for outstanding round balances. Select any penalties settled with this payment."}
            </Text>
            {unpaidPenalties.length ? (
              <>
                <Text
                  disableTranslation
                  style={{
                    color: colors.onSurface,
                    fontSize: scale(12),
                    lineHeight: scale(16),
                    fontFamily: "PlusJakartaSansSemiBold",
                  }}
                >
                  Outstanding penalties
                </Text>
                {unpaidPenalties.map((penalty) => (
                  <CheckboxField
                    key={penalty.savingPenaltyId}
                    label={`${penalty.reason} - ${formatMoney(
                      penalty.outstandingAmount,
                      details[0]?.currency,
                    )}`}
                    labelStyle={{
                      color: colors.onSurfaceVariant,
                      fontSize: scale(12),
                      lineHeight: scale(16),
                    }}
                    value={selectedPenaltyIds.includes(penalty.savingPenaltyId)}
                    onChangeText={(checked) =>
                      setSelectedPenaltyIds((current) =>
                        checked
                          ? [...current, penalty.savingPenaltyId]
                          : current.filter(
                              (id) => id !== penalty.savingPenaltyId,
                            ),
                      )
                    }
                  />
                ))}
              </>
            ) : null}
          </View>
        }
        buttonTitle="Record payment"
        cancelButtonTitle="Back"
        onCancel={onCancel}
        submitButtonPosition="footer"
        loading={saving || uploadingEvidence}
        disabled={saving || uploadingEvidence}
        onSubmit={(values) => void save(values)}
        onSuccess={() => {}}
        onError={() => {}}
        buttonTitleStyle={{
          textTransform: "none",
          fontFamily: "PlusJakartaSansMedium",
          fontSize: scale(12),
        }}
      />
    </View>
  );
}
