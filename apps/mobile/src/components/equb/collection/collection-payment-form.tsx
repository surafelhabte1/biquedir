import i18n from "@/i18n";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Select } from "@/src/components/ui/select";
import { DatePickerModal } from "react-native-paper-dates";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { DateField as BaseDateField } from "@/src/components/edir/date-field";
import Button from "@/src/components/ui/button";
import { Banner } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { useQueryClient } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput as RNTextInput,
  View,
} from "react-native";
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
import { Switch, useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  CalendarDays,
  Check,
  Copy,
  MinusCircle,
  Plus,
} from "lucide-react-native";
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

/** Payment method as a segmented control (same options and value as the select). */
export function PaymentMethodSegment({
  label,
  options,
  value,
  onChangeText,
  errorMessage,
  disabled,
}: {
  label: string;
  options: { value: string; label: string }[];
  value?: string;
  onChangeText?: (value: string) => void;
  errorMessage?: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View>
      <FieldLabel>{label}</FieldLabel>
      <View
        accessibilityRole="radiogroup"
        style={[
          componentStyles.segment,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              onPress={() => onChangeText?.(option.value)}
              style={[
                componentStyles.segmentItem,
                selected && { backgroundColor: colors.primaryContainer },
              ]}
            >
              <Text
                numberOfLines={1}
                style={{
                  color: selected ? colors.primary : colors.onSurfaceVariant,
                  fontSize: scale(12),
                  fontFamily: selected
                    ? "PlusJakartaSansBold"
                    : "PlusJakartaSansSemiBold",
                }}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {errorMessage ? (
        <Text style={{ color: colors.error, fontSize: scale(11) }}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const componentStyles = StyleSheet.create({
  content: {
    padding: 16,
    paddingBottom: 24,
    gap: 16,
  },
  fieldLabel: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
    marginBottom: 8,
  },
  fieldError: {
    fontSize: scale(11),
    marginTop: 4,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  copyButton: {
    width: 28,
    height: 28,
    marginBottom: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  listCard: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
  },
  penaltyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  rowMeta: {
    fontSize: scale(11.5),
  },
  rowAmount: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  box: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  boxText: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSans",
  },
  boxMultiline: {
    minHeight: 90,
    paddingTop: 12,
    textAlignVertical: "top",
  },
  amountBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingRight: 8,
  },
  amountText: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
    paddingVertical: 10,
  },
  fullChip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  fullChipText: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
  dateBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  twoColumns: {
    flexDirection: "row",
    gap: 12,
  },
  cardTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  roundLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  futureRound: {
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  laterRound: {
    gap: 8,
    paddingTop: 6,
  },
  roundChip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  roundChipText: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansBold",
  },
  addRound: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  addRoundText: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderTopWidth: 1,
  },
  submit: {
    marginTop: 0,
    marginBottom: 0,
    borderRadius: 14,
  },
  segment: {
    borderWidth: 1,
    flexDirection: "row",
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    borderRadius: 11,
    paddingHorizontal: 6,
  },
  sectionCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 8,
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
        !activeBankAccounts.some(
          (account) => account.id === values.bankAccountId,
        )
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
  const options = [
    {
      value: "",
      label: translateKey(en.equb.collection.noBankAccountSelected),
    },
    ...accounts.map((account) => ({
      value: account.id,
      label: `${account.bankName} · ${account.accountNumber}`,
    })),
  ];
  return (
    <View>
      <View style={componentStyles.labelRow}>
        <FieldLabel>
          {translateKey(en.equb.setup.bankAccountOptional)}
        </FieldLabel>
        {selected ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={translateKey(en.equb.setup.copyAccountNumber)}
            onPress={() =>
              void copyEqubBankAccountNumber(selected.accountNumber)
            }
            disabled={disabled}
            style={componentStyles.copyButton}
          >
            <Copy size={16} color={colors.primary} />
          </TouchableOpacity>
        ) : null}
      </View>
      <Select
        label={translateKey(en.equb.setup.bankAccountOptional)}
        showLabel={false}
        value={options.find((option) => option.value === (value ?? ""))?.label}
        placeholder={translateKey(en.equb.collection.selectBankAccount)}
        headerTitle={translateKey(en.equb.setup.bankAccountOptional)}
        data={options.map((option) => ({
          title: option.label,
          value: option.value,
          onPress: () => onChangeText?.(option.value),
        }))}
        errorMessage={errorMessage}
        disabled={disabled}
      />
    </View>
  );
}

export function FieldLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      disableTranslation
      style={[componentStyles.fieldLabel, { color: colors.onSurface }]}
    >
      {children}
    </Text>
  );
}

export function FieldError({ message }: { message?: string }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <Text style={[componentStyles.fieldError, { color: colors.error }]}>
      {message}
    </Text>
  );
}

/** Bordered single-line or multi-line input with the label rendered above it. */
export function BoxInput({
  value,
  onChangeText,
  placeholder,
  maxLength,
  multiline = false,
  error = false,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  error?: boolean;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <RNTextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.onSurfaceVariant}
      maxLength={maxLength}
      multiline={multiline}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[
        componentStyles.box,
        componentStyles.boxText,
        multiline && componentStyles.boxMultiline,
        {
          color: colors.onSurface,
          backgroundColor: colors.surface,
          borderColor: error
            ? colors.error
            : focused
              ? colors.primary
              : colors.outline,
          borderWidth: focused || error ? 1.5 : 1,
        },
      ]}
    />
  );
}

/** Amount box with the currency and a "Full" shortcut on the right. */
export function AmountInput({
  value,
  onChangeText,
  currency,
  onFull,
  fullLabel = translateKey(en.equb.collection.payFullAmount),
  error = false,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  currency?: string;
  onFull: () => void;
  /** Text on the quick-fill chip; "Full" by default. */
  fullLabel?: string;
  error?: boolean;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        componentStyles.box,
        componentStyles.amountBox,
        {
          backgroundColor: colors.surface,
          borderColor: error
            ? colors.error
            : focused
              ? colors.primary
              : colors.outline,
          borderWidth: focused || error ? 1.5 : 1,
        },
      ]}
    >
      <RNTextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType="decimal-pad"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[
          componentStyles.amountText,
          { color: colors.onSurface, flex: 1 },
        ]}
      />
      {currency ? (
        <Text
          disableTranslation
          style={[componentStyles.rowMeta, { color: colors.onSurfaceVariant }]}
        >
          {currency}
        </Text>
      ) : null}
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={fullLabel}
        onPress={onFull}
        style={[
          componentStyles.fullChip,
          { backgroundColor: colors.primaryContainer },
        ]}
      >
        <Text
          disableTranslation
          style={[componentStyles.fullChipText, { color: colors.primary }]}
        >
          {fullLabel}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function shortDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(
    i18n.language?.startsWith("am") ? "am" : "en",
    {
      month: "short",
      day: "numeric",
    },
  );
}

/** Date box with a calendar icon; opens the same date picker as DateField. */
function DateBox({
  value,
  onChangeText,
  error = false,
}: {
  value: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={translateKey(en.equb.collection.paymentDate)}
        onPress={() => setVisible(true)}
        style={[
          componentStyles.box,
          componentStyles.dateBox,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.error : colors.outline,
          },
        ]}
      >
        <CalendarDays size={18} color={colors.onSurfaceVariant} />
        <Text
          disableTranslation
          numberOfLines={1}
          style={[componentStyles.boxText, { color: colors.onSurface }]}
        >
          {shortDate(value)}
        </Text>
      </TouchableOpacity>
      <DatePickerModal
        locale={i18n.language?.startsWith("am") ? "am" : "en"}
        mode="single"
        visible={visible}
        date={value ? new Date(`${value}T12:00:00`) : undefined}
        onDismiss={() => setVisible(false)}
        onConfirm={({ date }) => {
          setVisible(false);
          if (date) {
            const month = String(date.getMonth() + 1).padStart(2, "0");
            const day = String(date.getDate()).padStart(2, "0");
            onChangeText?.(`${date.getFullYear()}-${month}-${day}`);
          }
        }}
      />
    </>
  );
}

function RoundChip({ roundNo }: { roundNo: number }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        componentStyles.roundChip,
        { backgroundColor: colors.secondaryContainer },
      ]}
    >
      <Text
        disableTranslation
        style={[componentStyles.roundChipText, { color: colors.onSurface }]}
      >
        {`R${roundNo}`}
      </Text>
    </View>
  );
}

function TotalLine({ label, amount }: { label: string; amount: string }) {
  const { colors } = useTheme();
  return (
    <Text
      disableTranslation
      style={[componentStyles.rowMeta, { color: colors.onSurfaceVariant }]}
    >
      {`${i18n.t(label)} `}
      <Text
        disableTranslation
        style={[componentStyles.rowAmount, { color: colors.onSurface }]}
      >
        {amount}
      </Text>
    </Text>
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
        // A round already covered by a request awaiting review is hidden.
        !entry.member?.hasPendingRequest &&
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
  const currency = member.currency || details[0]?.currency || "";
  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(
      paymentSchema(maxAmount, hasOtherAllocations, activeBankAccounts),
    ),
    defaultValues: {
      amount: String(Number(maxAmount.toFixed(4))),
      paymentMethod: availableMethods[0] ?? "CASH",
      bankAccountId: "",
      paidAt: currentPaymentDate(),
      externalReference: "",
      evidenceFileId: "",
      memberNote: "",
    },
  });
  const { control, handleSubmit, watch, setValue } = form;
  const paymentMethod = watch("paymentMethod");
  const amountValue = watch("amount");
  const needsTransferDetails = paymentMethod !== "CASH";

  // Same as the shared form: switching the method clears the transfer details.
  const previousMethod = useRef(paymentMethod);
  useEffect(() => {
    if (previousMethod.current !== paymentMethod) {
      setValue("bankAccountId", "");
      setValue("externalReference", "");
      setValue("evidenceFileId", "");
    }
    previousMethod.current = paymentMethod;
  }, [paymentMethod, setValue]);

  const selectedPenaltyTotal = unpaidPenalties
    .filter((penalty) => selectedPenaltyIds.includes(penalty.savingPenaltyId))
    .reduce((sum, penalty) => sum + Number(penalty.outstandingAmount), 0);
  const grandTotal =
    (collectionPaymentSettled ? 0 : Number(amountValue) || 0) +
    selectedPenaltyTotal +
    aheadTotal +
    futureTotal;
  const money = (value: number | string) =>
    `${formatMoney(String(value), currency)}${currency ? ` ${currency}` : ""}`;
  const busy = saving || uploadingEvidence;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={componentStyles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {isMemberSelf ? (
          <Banner
            tone="primary"
            message={translateKey(
              en.equb.collection
                .reportTheAmountYouPaidAndYourCollectorWillReviewIt,
            )}
          />
        ) : null}
        {isMemberSelf && activeBankAccounts.length === 0 ? (
          <Banner
            tone="warning"
            message={translateKey(
              en.equb.collection.noActiveBankAccountsConfigured,
            )}
          />
        ) : null}

        {unpaidPenalties.length ? (
          <View>
            <FieldLabel>
              {translateKey(en.equb.collection.outstandingPenalties)}
            </FieldLabel>
            <View
              style={[
                componentStyles.listCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              {unpaidPenalties.map((penalty, index) => {
                const checked = selectedPenaltyIds.includes(
                  penalty.savingPenaltyId,
                );
                const separator = penalty.reason.indexOf(":");
                const type =
                  separator < 0
                    ? translateKey(en.common.custom)
                    : penalty.reason.slice(0, separator).trim();
                return (
                  <TouchableOpacity
                    key={penalty.savingPenaltyId}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() =>
                      setSelectedPenaltyIds((current) =>
                        checked
                          ? current.filter(
                              (id) => id !== penalty.savingPenaltyId,
                            )
                          : [...current, penalty.savingPenaltyId],
                      )
                    }
                    style={[
                      componentStyles.penaltyRow,
                      index > 0 && {
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.outlineVariant,
                      },
                    ]}
                  >
                    <View
                      style={[
                        componentStyles.checkbox,
                        checked
                          ? {
                              backgroundColor: colors.primary,
                              borderColor: colors.primary,
                            }
                          : { borderColor: colors.outline },
                      ]}
                    >
                      {checked ? (
                        <Check size={16} color={colors.onPrimary} />
                      ) : null}
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text
                        disableTranslation
                        numberOfLines={1}
                        style={[
                          componentStyles.rowTitle,
                          { color: colors.onSurface },
                        ]}
                      >
                        {type}
                      </Text>
                      {penalty.roundNo ? (
                        <Text
                          disableTranslation
                          style={[
                            componentStyles.rowMeta,
                            { color: colors.onSurfaceVariant },
                          ]}
                        >
                          {i18n.t(
                            translateKey(en.equb.memberOverview.roundNumber),
                            { number: penalty.roundNo },
                          )}
                        </Text>
                      ) : null}
                    </View>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.rowAmount,
                        { color: colors.onSurface },
                      ]}
                    >
                      {money(penalty.outstandingAmount)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        ) : null}

        {!collectionPaymentSettled ? (
          <Controller
            control={control}
            name="amount"
            render={({ field, fieldState }) => (
              <View>
                <FieldLabel>
                  {translateKey(en.edir.eventsupport.paymentAmountEtb)}
                </FieldLabel>
                <AmountInput
                  value={field.value}
                  onChangeText={field.onChange}
                  currency={currency}
                  error={Boolean(fieldState.error)}
                  onFull={() =>
                    field.onChange(String(Number(maxAmount.toFixed(4))))
                  }
                />
                <FieldError message={fieldState.error?.message} />
              </View>
            )}
          />
        ) : null}

        <Controller
          control={control}
          name="paymentMethod"
          render={({ field, fieldState }) => (
            <PaymentMethodSegment
              label={translateKey(en.edir.contributions.paymentMethod)}
              options={options}
              value={field.value}
              onChangeText={field.onChange}
              errorMessage={fieldState.error?.message}
            />
          )}
        />

        {needsTransferDetails && activeBankAccounts.length ? (
          <Controller
            control={control}
            name="bankAccountId"
            render={({ field, fieldState }) => (
              <BankAccountSelectField
                accounts={activeBankAccounts}
                value={field.value}
                onChangeText={field.onChange}
                errorMessage={fieldState.error?.message}
              />
            )}
          />
        ) : null}

        <View style={componentStyles.twoColumns}>
          <Controller
            control={control}
            name="paidAt"
            render={({ field, fieldState }) => (
              <View style={{ flex: 1, minWidth: 0 }}>
                <FieldLabel>
                  {translateKey(en.equb.collection.paymentDate)}
                </FieldLabel>
                <DateBox
                  value={field.value || currentPaymentDate()}
                  onChangeText={field.onChange}
                  error={Boolean(fieldState.error)}
                />
                <FieldError message={fieldState.error?.message} />
              </View>
            )}
          />
          {needsTransferDetails ? (
            <Controller
              control={control}
              name="externalReference"
              render={({ field, fieldState }) => (
                <View style={{ flex: 1, minWidth: 0 }}>
                  <FieldLabel>
                    {translateKey(en.equb.collection.transactionRef)}
                  </FieldLabel>
                  <BoxInput
                    value={field.value}
                    onChangeText={field.onChange}
                    placeholder="TXN-..."
                    maxLength={200}
                    error={Boolean(fieldState.error)}
                  />
                  <FieldError message={fieldState.error?.message} />
                </View>
              )}
            />
          ) : null}
        </View>

        {needsTransferDetails ? (
          <Controller
            control={control}
            name="evidenceFileId"
            render={({ field, fieldState }) => (
              <EvidenceUploadField
                tenantId={tenantId}
                onUploadingChange={setUploadingEvidence}
                value={field.value}
                onChangeText={field.onChange}
                error={Boolean(fieldState.error)}
                errorMessage={fieldState.error?.message}
              />
            )}
          />
        ) : null}

        {laterRounds.length ? (
          <View
            style={[
              componentStyles.sectionCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <Text
              disableTranslation
              style={[componentStyles.cardTitle, { color: colors.onSurface }]}
            >
              {translateKey(en.equb.collection.alsoCoverLaterRounds)}
            </Text>
            {laterRounds.map((entry) => {
              const due =
                Number(entry.member.outstandingAmount) +
                Number(entry.member.additionalOutstandingAmount || 0);
              const key = String(entry.round.roundNo);
              return (
                <View key={key} style={componentStyles.laterRound}>
                  <View style={componentStyles.roundLine}>
                    <RoundChip roundNo={entry.round.roundNo} />
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.rowMeta,
                        { flex: 1, color: colors.onSurfaceVariant },
                      ]}
                    >
                      {i18n.t(
                        translateKey(
                          en.equb.collection.roundValueOwesAmountValue,
                        ),
                        { round: entry.round.roundNo, amount: money(due) },
                      )}
                    </Text>
                  </View>
                  <AmountInput
                    value={ahead[key] ?? ""}
                    onChangeText={(value) =>
                      setAhead((current) => ({ ...current, [key]: value }))
                    }
                    currency={currency}
                    onFull={() =>
                      setAhead((current) => ({
                        ...current,
                        [key]: String(due),
                      }))
                    }
                  />
                </View>
              );
            })}
            {aheadTotal > 0 ? (
              <TotalLine
                label={translateKey(en.equb.collection.laterRoundsTotal)}
                amount={money(aheadTotal)}
              />
            ) : null}
          </View>
        ) : null}

        {canAddFutureRounds ||
        futureRoundPayments.length ||
        member.futureRoundPayments?.length ? (
          <View
            style={[
              componentStyles.sectionCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <View style={componentStyles.toggleRow}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text
                  disableTranslation
                  style={[
                    componentStyles.cardTitle,
                    { color: colors.onSurface },
                  ]}
                >
                  {translateKey(en.equb.collection.nextRoundPayments)}
                </Text>
                <Text
                  disableTranslation
                  style={[
                    componentStyles.rowMeta,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {translateKey(en.equb.collection.prepayFutureRoundsNow)}
                </Text>
              </View>
              <Switch
                value={futureRoundPayments.length > 0}
                disabled={!canAddFutureRounds && !futureRoundPayments.length}
                color={colors.primary}
                onValueChange={(on) =>
                  setFutureRoundPayments(on ? [nextUnopenedRound] : [])
                }
              />
            </View>
            {member.futureRoundPayments?.map((payment) => (
              <View
                key={`paid-${payment.roundNo}`}
                style={componentStyles.roundLine}
              >
                <RoundChip roundNo={payment.roundNo} />
                <Text
                  disableTranslation
                  style={[
                    componentStyles.rowMeta,
                    { flex: 1, color: colors.onSurfaceVariant },
                  ]}
                >
                  {i18n.t(
                    translateKey(en.equb.collection.roundValueAmountRecorded),
                    { round: payment.roundNo, amount: money(payment.amount) },
                  )}
                </Text>
              </View>
            ))}
            {futureRoundPayments.map((roundNo) => (
              <View
                key={roundNo}
                style={[
                  componentStyles.roundLine,
                  componentStyles.futureRound,
                  { borderBottomColor: colors.outlineVariant },
                ]}
              >
                <RoundChip roundNo={roundNo} />
                <Text
                  disableTranslation
                  style={[
                    componentStyles.rowMeta,
                    { flex: 1, color: colors.onSurfaceVariant },
                  ]}
                >
                  {i18n.t(
                    translateKey(en.equb.collection.roundValueAmountValue),
                    { round: roundNo, amount: money(futureRoundAmount) },
                  )}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={translateKey(
                    en.common.remove,
                    "common.remove",
                  )}
                  onPress={() =>
                    setFutureRoundPayments((current) =>
                      current
                        .filter((item) => item !== roundNo)
                        .map((_, index) => nextUnopenedRound + index),
                    )
                  }
                >
                  <MinusCircle size={20} color={colors.error} />
                </TouchableOpacity>
              </View>
            ))}
            {canAddFutureRounds && futureRoundPayments.length ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() =>
                  setFutureRoundPayments((current) => [
                    ...current,
                    nextUnopenedRound + current.length,
                  ])
                }
                style={[
                  componentStyles.addRound,
                  { borderColor: colors.outline },
                ]}
              >
                <View style={componentStyles.roundLine}>
                  <Plus size={16} color={colors.onSurface} />
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.addRoundText,
                      { color: colors.onSurface },
                    ]}
                  >
                    {translateKey(en.equb.collection.addNextRoundPayment)}
                  </Text>
                </View>
              </TouchableOpacity>
            ) : null}
            {futureTotal > 0 ? (
              <TotalLine
                label={translateKey(en.equb.collection.futureRoundsTotal)}
                amount={money(futureTotal)}
              />
            ) : null}
          </View>
        ) : null}

        {isMemberSelf ? (
          <Controller
            control={control}
            name="memberNote"
            render={({ field, fieldState }) => (
              <View>
                <FieldLabel>
                  {translateKey(en.edir.contributions.memberNote)}
                </FieldLabel>
                <BoxInput
                  value={field.value}
                  onChangeText={field.onChange}
                  maxLength={500}
                  multiline
                  error={Boolean(fieldState.error)}
                />
                <FieldError message={fieldState.error?.message} />
              </View>
            )}
          />
        ) : null}
      </ScrollView>
      <View
        style={[
          componentStyles.footer,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.outlineVariant,
          },
        ]}
      >
        <Button
          title={`${i18n.t(translateKey(en.edir.contributions.recordPayment))}${grandTotal > 0 ? ` · ${money(grandTotal)}` : ""}`}
          onPress={() => {
            // Nothing selected to pay: explain instead of submitting.
            if (grandTotal <= 0) {
              Toast.show({
                type: "error",
                text1: translateKey(en.equb.collection.nothingToRecord),
                text2: translateKey(
                  en.equb.collection.selectAPenaltyOrNextRoundPaymentToRecord,
                ),
              });
              return;
            }
            void handleSubmit((values) => save(values))();
          }}
          loading={busy}
          disabled={busy}
          style={componentStyles.submit}
        />
      </View>
    </KeyboardAvoidingView>
  );
}
