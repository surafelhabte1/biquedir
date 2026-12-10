import i18n from "@/i18n";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { DateField as BaseDateField } from "@/src/components/edir/date-field";
import { CheckboxField } from "@/src/components/edir/checkbox-field";
import Button, { buttonMode } from "@/src/components/ui/button";
import {
  textInputMode,
  TextArea,
  TextInput,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { useQueryClient } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { useState } from "react";
import { z } from "zod";
import { StyleSheet, View } from "react-native";
import {
  SavingPaymentMethods,
  paymentMethodNeedsReference,
} from "../../../../../../packages/validation/src/equb";
import type {
  EqubCollectionCellDetail,
  EqubRoundGroup,
  EqubRoundMemberRow,
} from "../../../../../../packages/contracts/src/equb";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { workspacePath } from "../workspace-data";
import { formatMoney } from "../workspace-shared";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Copy } from "lucide-react-native";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { copyEqubBankAccountNumber } from "../setup/bank-account-utils";
import type { EqubBankAccount } from "../../../../../../packages/contracts/src/equb";

type PaymentFormValues = {
  amount: string;
  paymentMethod: (typeof SavingPaymentMethods)[number];
  bankAccountId: string;
  paidAt: string;
  externalReference: string;
  evidenceFileId: string;
  memberNote: string;
};

function currentPaymentDate() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function savingObligations(details: EqubCollectionCellDetail[]) {
  return [
    ...details.map((detail) => ({
      obligationId: detail.obligationId,
      outstanding: Number(detail.outstandingAmount),
    })),
    ...details.flatMap((detail) =>
      detail.additionalId && Number(detail.additionalOutstanding) > 0
        ? [
            {
              obligationId: detail.additionalId,
              outstanding: Number(detail.additionalOutstanding),
            },
          ]
        : [],
    ),
  ];
}

export function DateField(props: ComponentProps<typeof BaseDateField>) {
  return (
    <BaseDateField {...props} value={props.value || currentPaymentDate()} />
  );
}

const componentStyles = StyleSheet.create({
  futureRoundRow: {
    gap: 6,
    paddingVertical: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#D1D5DB",
  },
  futureRoundLabel: {
    flex: 1,
  },
});

function paymentSchema(
  maxAmount: number,
  hasOtherAllocations: boolean,
  activeBankAccounts: EqubBankAccount[],
) {
  return z
    .object({
      amount: z
        .string()
        .regex(/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/)
        .refine(
          (value) => Number(value) >= 0,
          translateKey(en.equb.collection.enterAValidPaymentAmount),
        ),
      paymentMethod: z.enum(SavingPaymentMethods),
      bankAccountId: z.string(),
      paidAt: z.iso.date(),
      externalReference: z.string().trim().max(200),
      evidenceFileId: z.string(),
      memberNote: z.string().trim().max(500),
    })
    .superRefine((values, context) => {
      if (Number(values.amount) <= 0 && !hasOtherAllocations) {
        context.addIssue({
          code: "custom",
          path: ["amount"],
          message: translateKey(
            en.equb.collection.enterAnAmountOrSelectAPenaltyToSettle,
          ),
        });
      }
      if (Number(values.amount) > maxAmount) {
        context.addIssue({
          code: "custom",
          path: ["amount"],
          message: translateKey(
            en.equb.collection.thePaymentCannotExceedTheOutstandingAmount,
          ),
        });
      }
      if (
        values.bankAccountId &&
        !activeBankAccounts.some((account) => account.id === values.bankAccountId)
      ) {
        context.addIssue({
          code: "custom",
          path: ["bankAccountId"],
          message: translateKey(en.equb.collection.selectAnActiveBankAccount),
        });
      }
      if (
        paymentMethodNeedsReference(values.paymentMethod) &&
        !values.externalReference
      ) {
        context.addIssue({
          code: "custom",
          path: ["externalReference"],
          message: translateKey(
            en.equb.collection.enterTheTransactionReferenceForATransfer,
          ),
        });
      }
      if (paymentMethodNeedsReference(values.paymentMethod)) {
        if (
          values.evidenceFileId &&
          !z.uuid().safeParse(values.evidenceFileId).success
        ) {
          context.addIssue({
            code: "custom",
            path: ["evidenceFileId"],
            message: translateKey(
              en.equb.collection.chooseAValidEvidenceDocument,
            ),
          });
        }
      }
    });
}

function BankAccountSelectField({
  value,
  onChangeText,
  accounts,
  disabled,
  errorMessage,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  accounts: EqubBankAccount[];
  disabled?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const selected = accounts.find((account) => account.id === value);
  const label = translateKey(en.equb.collection.selectBankAccount);
  return (
    <View style={{ gap: 8 }}>
      <StaticSelect
        label={translateKey(en.equb.setup.bankAccountOptional)}
        placeholder={label}
        value={value}
        onChangeText={onChangeText}
        disabled={disabled}
        options={[
          {
            value: "",
            label: translateKey(en.equb.collection.noBankAccountSelected),
          },
          ...accounts.map((account) => ({
            value: account.id,
            label: `${account.bankName} · ${account.accountNumber}`,
          })),
        ]}
      />
      {selected ? (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            padding: 10,
            borderRadius: 10,
            backgroundColor: colors.surfaceVariant,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text
              disableTranslation
              style={{ color: colors.onSurface, fontFamily: "PlusJakartaSansSemiBold" }}
            >
              {selected.bankName}
            </Text>
            <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
              {selected.accountNumber}
            </Text>
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(
              en.equb.setup.copyAccountNumber,
            )}
            onPress={() => void copyEqubBankAccountNumber(selected.accountNumber)}
            disabled={disabled}
          >
            <Copy size={18} color={colors.primary} />
          </TouchableOpacity>
        </View>
      ) : null}
      {errorMessage ? (
        <Text style={{ color: colors.error }}>{errorMessage}</Text>
      ) : null}
    </View>
  );
}

export function CollectionPaymentForm({
  tenantId,
  workspaceId,
  cycleId,
  member,
  details,
  methods,
  round,
  rounds,
  maxRounds,
  bankAccounts = [],
  legacyBankAccountInfo,
  isMemberSelf = false,
  pendingRequests = [],
  onCancel,
  onSaved,
}: {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  member: EqubRoundMemberRow;
  details: EqubCollectionCellDetail[];
  methods: string[];
  round: EqubRoundGroup;
  rounds: EqubRoundGroup[];
  maxRounds: number;
  bankAccounts?: EqubBankAccount[];
  legacyBankAccountInfo?: string;
  isMemberSelf?: boolean;
  pendingRequests?: EqubCollectionCellDetail["pendingRequests"];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [selectedPenaltyIds, setSelectedPenaltyIds] = useState<string[]>([]);
  const [ahead, setAhead] = useState<Record<string, string>>({});
  const [futureRoundPayments, setFutureRoundPayments] = useState<number[]>([]);
  const maxAmount = details.reduce(
    (sum, detail) =>
      sum +
      Number(detail.outstandingAmount) +
      Number(detail.additionalOutstanding || 0),
    0,
  );
  const collectionPaymentSettled =
    details.length > 0 &&
    details.every(
      (detail) =>
        Number(detail.outstandingAmount) <= 0 &&
        Number(detail.additionalOutstanding || 0) <= 0,
    );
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
  const activeBankAccounts = bankAccounts.filter((account) => account.isActive);
  const laterRounds = rounds
    .filter((item) => item.roundNo > round.roundNo)
    .map((item) => ({
      round: item,
      member: item.members.find((row) => row.userId === member.userId),
    }))
    .filter(
      (
        entry,
      ): entry is {
        round: EqubRoundGroup;
        member: EqubRoundMemberRow;
      } =>
        Boolean(entry.member) &&
        Number(entry.member.outstandingAmount) +
          Number(entry.member.additionalOutstandingAmount || 0) >
          0,
    );
  const latestOpenedRound = rounds.reduce(
    (latest, item) => Math.max(latest, item.roundNo),
    0,
  );
  const nextUnopenedRound =
    Math.max(
      latestOpenedRound,
      ...(member.futureRoundPayments ?? []).map((item) => item.roundNo),
      ...pendingRequests
        .filter((request) => request.status === "PENDING")
        .flatMap(
          (request) =>
            request.futureRoundPayments?.map((item) => item.roundNo) ?? [],
        ),
    ) + 1;
  const canAddFutureRounds =
    nextUnopenedRound + futureRoundPayments.length <= maxRounds;
  const futureRoundSavingAmount = Number(member.expectedAmount || 0);
  const futureRoundAdditionalAmount = Number(
    member.additionalExpectedAmount || 0,
  );
  const futureRoundAmount =
    futureRoundSavingAmount + futureRoundAdditionalAmount;
  const futureTotal = futureRoundPayments.length * futureRoundAmount;
  const aheadTotal = Object.values(ahead).reduce(
    (sum, value) => sum + (Number(value) || 0),
    0,
  );
  const hasOtherAllocations =
    selectedPenaltyIds.length > 0 ||
    aheadTotal > 0 ||
    futureRoundPayments.length > 0;
  const options = (
    availableMethods.length ? availableMethods : SavingPaymentMethods
  ).map((method) => ({
    value: method,
    label:
      method === "MOBILE_TRANSFER"
        ? translateKey(en.edir.contributions.mobileTransfer)
        : method === "BRANCH_TRANSFER"
          ? translateKey(en.edir.contributions.branchTransfer)
          : translateKey(en.edir.contributions.cash),
  }));
  const fields: FieldConfig<PaymentFormValues>[] = [
    ...(!collectionPaymentSettled
      ? [
          {
            name: "amount" as const,
            element: TextInput,
            props: {
              label: translateKey(
                en.edir.eventsupport.paymentAmountEtb,
                "edir.eventsupport.paymentAmountEtb",
              ),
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
        label: translateKey(en.edir.contributions.paymentMethod),
        placeholder: translateKey(en.equb.collection.choosePaymentMethod),
        options,
      },
    },
    ...(activeBankAccounts.length
      ? [
          {
            name: "bankAccountId" as const,
            element: BankAccountSelectField,
            props: { accounts: activeBankAccounts },
            dependsOn: "paymentMethod",
            showIf: (method) => method !== "CASH",
          },
        ]
      : []),
    {
      name: "paidAt",
      element: DateField,
      props: { label: translateKey(en.equb.collection.paymentDate) },
    },
    {
      name: "externalReference",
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
      name: "evidenceFileId",
      element: EvidenceUploadField,
      props: { tenantId, onUploadingChange: setUploadingEvidence },
      dependsOn: "paymentMethod",
      showIf: (method) => method !== "CASH",
    },
    ...(isMemberSelf
      ? [
          {
            name: "memberNote" as const,
            element: TextArea,
            props: {
              label: translateKey(en.edir.contributions.memberNote),
              mode: textInputMode.OUTLINE,
              maxLength: 500,
              numberOfLines: 3,
            },
          },
        ]
      : []),
  ];

  async function save(values: PaymentFormValues) {
    if (!member.cycleParticipationIds.length) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.collection.couldNotRecordPayment),
        text2: translateKey(
          en.equb.collection.noCycleParticipationIsLinkedToThisMember,
        ),
      });
      return;
    }
    setSaving(true);
    try {
      const allocations: Array<{ obligationId: string; amount: string }> = [];
      const spread = (
        items: Array<{ obligationId: string; outstanding: number }>,
        amount: number,
      ) => {
        let remaining = amount;
        const result: Array<{ obligationId: string; amount: string }> = [];
        for (const item of items) {
          if (remaining <= 0) break;
          const allocation = Math.min(item.outstanding, remaining);
          if (allocation <= 0) continue;
          result.push({
            obligationId: item.obligationId,
            amount: String(Number(allocation.toFixed(4))),
          });
          remaining -= allocation;
        }
        return { allocations: result, remaining };
      };
      const currentItems = savingObligations(details);
      const currentAllocations = spread(currentItems, Number(values.amount));
      allocations.push(...currentAllocations.allocations);
      if (currentAllocations.remaining > 0.0001) {
        throw new Error(
          translateKey(
            en.equb.collection.thePaymentAmountExceedsTheOutstandingBalance,
          ),
        );
      }

      for (const entry of laterRounds) {
        const amount = Number(ahead[String(entry.round.roundNo)] ?? "0");
        if (amount <= 0) continue;
        const futureDetails = await Promise.all(
          entry.member.obligationIds.map((obligationId) =>
            apiRequest<EqubCollectionCellDetail>(
              `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/obligations/${encodeURIComponent(obligationId)}`,
            ),
          ),
        );
        const aheadAllocations = spread(
          savingObligations(futureDetails),
          amount,
        );
        if (aheadAllocations.remaining > 0.0001) {
          throw new Error(
            i18n.t(translateKey(en.equb.collection.roundCannotTakeThatMuch), {
              round: entry.round.roundNo,
            }),
          );
        }
        allocations.push(...aheadAllocations.allocations);
      }

      for (const penalty of unpaidPenalties) {
        if (selectedPenaltyIds.includes(penalty.savingPenaltyId)) {
          allocations.push({
            obligationId: penalty.savingPenaltyId,
            amount: penalty.outstandingAmount,
          });
        }
      }
      if (!allocations.length && !futureRoundPayments.length) {
        throw new Error(
          translateKey(
            en.equb.collection.enterAnAmountOrSelectAPenaltyToSettle,
          ),
        );
      }

      const data = {
        ...(isMemberSelf
          ? { cycleId }
          : { cycleParticipationId: member.cycleParticipationIds[0] }),
        paymentMethod: values.paymentMethod,
        paidAt: values.paidAt || currentPaymentDate(),
        ...(values.externalReference
          ? { externalReference: values.externalReference.trim() }
          : {}),
        ...(values.paymentMethod !== "CASH" && values.bankAccountId
          ? { bankAccountId: values.bankAccountId }
          : {}),
        ...(values.evidenceFileId
          ? { evidenceFileId: values.evidenceFileId }
          : {}),
        ...(isMemberSelf && values.memberNote.trim()
          ? { memberNote: values.memberNote.trim() }
          : {}),
        allocations,
        ...(futureRoundPayments.length
          ? {
              futureRoundPayments: futureRoundPayments.map((roundNo) => ({
                roundNo,
                cycleParticipationIds: member.cycleParticipationIds,
              })),
            }
          : {}),
      };
      if (isMemberSelf) {
        await apiRequest(
          `/api/member-portal/${encodeURIComponent(tenantId)}/EQUB/payment-requests`,
          { method: "POST", data },
        );
      } else {
        await apiRequest(
          `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/payments`,
          { method: "POST", data },
        );
      }
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["equb-collection", tenantId, workspaceId, cycleId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["equb-collection-member", tenantId, workspaceId, cycleId],
        }),
      ]);
      Toast.show({
        type: "success",
        text1: translateKey(
          isMemberSelf
            ? en.equb.collection.paymentReportSubmitted
            : en.equb.collection.paymentRecorded,
        ),
      });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(
          isMemberSelf
            ? en.equb.collection.couldNotSubmitPaymentReport
            : en.equb.collection.couldNotRecordPayment,
        ),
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

  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, padding: 0, backgroundColor: colors.background }}>
      <FormWrapper<PaymentFormValues>
        headerTitle={translateKey(en.equb.collection.addPayment)}
        headerShown={false}
        defaultValues={{
          amount: String(Number(maxAmount.toFixed(4))),
          paymentMethod: availableMethods[0] ?? "CASH",
          bankAccountId: "",
          paidAt: currentPaymentDate(),
          externalReference: "",
          evidenceFileId: "",
          memberNote: "",
        }}
        schema={paymentSchema(
          maxAmount,
          hasOtherAllocations,
          activeBankAccounts,
        )}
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
              {isMemberSelf
                ? translateKey(
                    en.equb.collection
                      .reportTheAmountYouPaidAndYourCollectorWillReviewIt,
                  )
                : collectionPaymentSettled
                  ? translateKey(
                      en.equb.collection
                        .theCollectionPaymentIsSettledSelectAnyOutstandingPenaltiesBeingPaid,
                    )
                  : translateKey(
                      en.equb.collection
                        .enterTheAmountReceivedForOutstandingRoundBalancesSelectAnyPenaltiesSettledWithThisPayment,
                    )}
            </Text>
            {isMemberSelf && activeBankAccounts.length === 0 ? (
              <Text
                disableTranslation
                style={{
                  color: colors.onSurfaceVariant,
                  fontSize: scale(12),
                  lineHeight: scale(17),
                }}
              >
                {translateKey(
                  en.equb.collection.noActiveBankAccountsConfigured,
                )}
              </Text>
            ) : null}
            {isMemberSelf &&
            activeBankAccounts.length === 0 &&
            legacyBankAccountInfo ? (
              <View style={{ gap: 4 }}>
                <Text
                  disableTranslation
                  style={{
                    color: colors.onSurface,
                    fontSize: scale(12),
                    fontFamily: "PlusJakartaSansSemiBold",
                  }}
                >
                  {translateKey(en.equb.setup.legacyBankAccountInfo)}
                </Text>
                <Text
                  disableTranslation
                  style={{
                    color: colors.onSurfaceVariant,
                    fontSize: scale(12),
                  }}
                >
                  {legacyBankAccountInfo}
                </Text>
              </View>
            ) : null}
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
                  {translateKey(en.equb.collection.outstandingPenalties)}
                </Text>
                {unpaidPenalties.map((penalty) => (
                  <CheckboxField
                    key={penalty.savingPenaltyId}
                    label={i18n.t(translateKey(en.equb.valueValue2), {
                      value0: penalty.reason,
                      value1: formatMoney(
                        penalty.outstandingAmount,
                        details[0]?.currency,
                      ),
                    })}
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
            {laterRounds.length ? (
              <View style={{ gap: 8, marginTop: 6 }}>
                <Text
                  disableTranslation
                  style={{
                    color: colors.onSurface,
                    fontSize: scale(12),
                    fontFamily: "PlusJakartaSansSemiBold",
                  }}
                >
                  {translateKey(en.equb.collection.alsoCoverLaterRounds)}
                </Text>
                {laterRounds.map((entry) => {
                  const due =
                    Number(entry.member.outstandingAmount) +
                    Number(entry.member.additionalOutstandingAmount || 0);
                  return (
                    <View
                      key={entry.round.roundNo}
                      style={componentStyles.futureRoundRow}
                    >
                      <Text
                        disableTranslation
                        style={[
                          styles.body,
                          componentStyles.futureRoundLabel,
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {i18n.t(
                          translateKey(
                            en.equb.collection.roundValueOwesAmountValue,
                          ),
                          {
                            round: entry.round.roundNo,
                            amount: formatMoney(
                              String(due),
                              entry.member.currency || details[0]?.currency,
                            ),
                          },
                        )}
                      </Text>
                      <TextInput
                        label={translateKey(en.common.amount, "common.amount")}
                        mode={textInputMode.OUTLINE}
                        keyboardType="decimal-pad"
                        value={ahead[String(entry.round.roundNo)] ?? ""}
                        onChangeText={(value) =>
                          setAhead((current) => ({
                            ...current,
                            [String(entry.round.roundNo)]: value,
                          }))
                        }
                      />
                      <Button
                        title={translateKey(en.equb.collection.payFullAmount)}
                        onPress={() =>
                          setAhead((current) => ({
                            ...current,
                            [String(entry.round.roundNo)]: String(due),
                          }))
                        }
                        mode={buttonMode.OUTLINE}
                        tranparent
                        textColor={colors.primary}
                      />
                    </View>
                  );
                })}
                {aheadTotal > 0 ? (
                  <Text
                    disableTranslation
                    style={{ color: colors.onSurface, textAlign: "right" }}
                  >
                    {i18n.t(
                      translateKey(en.equb.collection.laterRoundsTotalValue),
                      {
                        amount: formatMoney(
                          String(aheadTotal),
                          details[0]?.currency,
                        ),
                      },
                    )}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {canAddFutureRounds || member.futureRoundPayments?.length ? (
              <View style={{ gap: 6, marginTop: 6 }}>
                <Text
                  disableTranslation
                  style={{
                    color: colors.onSurface,
                    fontSize: scale(12),
                    fontFamily: "PlusJakartaSansSemiBold",
                  }}
                >
                  {translateKey(en.equb.collection.nextRoundPayments)}
                </Text>
                {member.futureRoundPayments?.map((payment) => (
                  <Text
                    key={`paid-${payment.roundNo}`}
                    disableTranslation
                    style={{ color: colors.onSurfaceVariant }}
                  >
                    {i18n.t(
                      translateKey(en.equb.collection.roundValueAmountRecorded),
                      {
                        round: payment.roundNo,
                        amount: formatMoney(
                          payment.amount,
                          member.currency || details[0]?.currency,
                        ),
                      },
                    )}
                  </Text>
                ))}
                {futureRoundPayments.map((roundNo) => (
                  <View key={roundNo} style={componentStyles.futureRoundRow}>
                    <Text
                      disableTranslation
                      style={[
                        styles.body,
                        componentStyles.futureRoundLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {i18n.t(
                        translateKey(en.equb.collection.roundValueAmountValue),
                        {
                          round: roundNo,
                          amount: formatMoney(
                            String(futureRoundAmount),
                            member.currency || details[0]?.currency,
                          ),
                        },
                      )}
                    </Text>
                    <Button
                      title={translateKey(en.common.remove, "common.remove")}
                      onPress={() =>
                        setFutureRoundPayments((current) =>
                          current
                            .filter((item) => item !== roundNo)
                            .map((_, index) => nextUnopenedRound + index),
                        )
                      }
                      mode={buttonMode.OUTLINE}
                      tranparent
                      textColor={colors.error}
                    />
                  </View>
                ))}
                {canAddFutureRounds ? (
                  <Button
                    title={translateKey(en.equb.collection.addNextRoundPayment)}
                    onPress={() =>
                      setFutureRoundPayments((current) => [
                        ...current,
                        nextUnopenedRound + current.length,
                      ])
                    }
                    mode={buttonMode.OUTLINE}
                    tranparent
                    textColor={colors.primary}
                  />
                ) : null}
                {futureTotal > 0 ? (
                  <Text
                    disableTranslation
                    style={{ color: colors.onSurface, textAlign: "right" }}
                  >
                    {i18n.t(
                      translateKey(en.equb.collection.futureRoundsTotalValue),
                      {
                        amount: formatMoney(
                          String(futureTotal),
                          member.currency || details[0]?.currency,
                        ),
                      },
                    )}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
        }
        buttonTitle={translateKey(en.edir.contributions.recordPayment)}
        cancelButtonTitle={translateKey(
          en.equb.payout.back,
          "equb.payout.back",
        )}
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
