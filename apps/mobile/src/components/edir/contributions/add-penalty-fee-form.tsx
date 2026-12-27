import {
  FormWrapper,
  type FieldConfig,
  type FormWrapperRef,
} from "@/src/components/forms/form-wrapper";
import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ChevronRight, UserPlus } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateField } from "../date-field";
import { createObligation, type ContributionScope } from "./contribution-data";
import { FeeTypeField, type FeeTypeOption } from "./fee-type-field";
import { usePenaltyFeeDraftStore } from "./penalty-fee-draft.store";
import {
  localDate,
  penaltyFeeTypeOptions,
  type ContributionMember,
  type CustomObligationAmount,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type PenaltyFeeValues = {
  type: string;
  amount: string;
  reason: string;
  dueDate: string;
};

const customPrefix = "CUSTOM_OBLIGATION:";
const emptyMembershipIds: string[] = [];

const amountPattern = /^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/;

// Amount (typed for "Other", fixed from Amount settings otherwise) beside the
// due date. Bound to `dueDate`; the amount goes through the form ref.
function AmountDueDateField({
  value,
  onChangeText,
  error,
  errorMessage,
  amountEditable,
  amountValue,
  onAmountChange,
  amountError,
  bottomSheetInput,
}: {
  value?: string;
  onChangeText?: (value: string) => void;
  error?: boolean;
  errorMessage?: string;
  amountEditable: boolean;
  amountValue: string;
  onAmountChange: (value: string) => void;
  amountError?: string;
  bottomSheetInput?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.amountDue}>
      <View style={styles.amountDueRow}>
        <View style={styles.amountDueCell}>
          {amountEditable ? (
            <TextInput
              label={translateKey(en.common.amount)}
              mode={textInputMode.OUTLINE}
              keyboardType="decimal-pad"
              value={amountValue}
              onChangeText={onAmountChange}
              error={Boolean(amountError)}
              bottomSheetInput={bottomSheetInput}
              right={() => (
                <Text
                  disableTranslation
                  style={[
                    styles.fixedAmountUnit,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  ETB
                </Text>
              )}
            />
          ) : (
            <View style={styles.fixedAmount}>
              <Text
                disableTranslation
                style={[styles.fieldLabel, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.common.amount))}
              </Text>
              <View
                style={[
                  styles.fixedAmountBox,
                  {
                    borderColor: colors.outline,
                    backgroundColor: colors.surfaceVariant,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.fixedAmountValue, { color: colors.onSurface }]}
                >
                  {amountValue
                    ? Number(amountValue).toLocaleString(undefined, {
                        maximumFractionDigits: 2,
                      })
                    : "-"}
                </Text>
                <Text
                  disableTranslation
                  style={[
                    styles.fixedAmountUnit,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  ETB
                </Text>
              </View>
            </View>
          )}
        </View>
        <View style={styles.amountDueCell}>
          <DateField
            compact
            label={translateKey(en.edir.contributions.dueDate)}
            value={value}
            onChangeText={onChangeText}
            error={error}
          />
        </View>
      </View>
      {amountError ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {amountError}
        </Text>
      ) : null}
      {error && errorMessage ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

function penaltyFeeSchema(options: FeeTypeOption[]) {
  return z
    .object({
      type: z
        .string()
        .min(1, translateKey(en.edir.contributions.chooseAPenaltyFeeType)),
      amount: z.string().trim(),
      reason: z
        .string()
        .trim()
        .min(
          3,
          translateKey(
            en.edir.contributions
              .describeWhyThisFeeWasRecordedAtLeast3Characters,
          ),
        )
        .max(1000),
      dueDate: z
        .string()
        .min(1, translateKey(en.edir.contributions.chooseADueDate)),
    })
    .superRefine((values, context) => {
      const option = options.find((item) => item.value === values.type);
      if (values.type === "OTHER") {
        // Hand-entered amount: checked in confirmSave, shown under the amount box.
      } else if (!option?.amount || Number(option.amount) <= 0) {
        context.addIssue({
          code: "custom",
          path: ["type"],
          message: translateKey(
            en.edir.contributions
              .configureAFixedAmountForThisTypeInAmountSettingsFirst,
          ),
        });
      }
    });
}

export function AddPenaltyFeeForm({
  scope,
  members,
  obligationAmounts,
  customObligationAmounts,
  initialValues,
  bottomSheetMode = false,
  onSelectMembers,
  onCancel,
  onDone,
}: {
  scope: ContributionScope;
  members: ContributionMember[];
  obligationAmounts: Record<string, string>;
  customObligationAmounts: CustomObligationAmount[];
  initialValues?: PenaltyFeeValues;
  bottomSheetMode?: boolean;
  onSelectMembers: () => void;
  onCancel?: () => void;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [amountError, setAmountError] = useState("");
  const formRef = useRef<FormWrapperRef<PenaltyFeeValues>>(null);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
  const selectedMembershipIds = usePenaltyFeeDraftStore(
    (state) => state.draft?.membershipIds ?? emptyMembershipIds,
  );
  const setDraft = usePenaltyFeeDraftStore((state) => state.setDraft);
  const setDraftValues = usePenaltyFeeDraftStore(
    (state) => state.setDraftValues,
  );
  const clearDraft = usePenaltyFeeDraftStore((state) => state.clearDraft);

  const typeOptions = useMemo<FeeTypeOption[]>(
    () => [
      ...penaltyFeeTypeOptions.map(({ value, label }) => ({
        value,
        label,
        amount:
          value === "OTHER" ? undefined : (obligationAmounts[value] ?? ""),
      })),
      ...customObligationAmounts.map((item) => ({
        value: `${customPrefix}${item.id}`,
        label: item.name,
        amount: item.amount,
      })),
    ],
    [customObligationAmounts, obligationAmounts],
  );
  const defaultValues = useMemo<PenaltyFeeValues>(
    () =>
      initialValues ?? {
        type: "PENALTY",
        amount: "",
        reason: "",
        dueDate: localDate(),
      },
    [initialValues],
  );

  useEffect(() => {
    if (!usePenaltyFeeDraftStore.getState().draft) {
      setDraft({
        ...defaultValues,
        membershipIds: members.map((member) => member.membershipId),
      });
    }
  }, [defaultValues, members, setDraft]);

  const draftType = usePenaltyFeeDraftStore(
    (state) => state.draft?.type ?? defaultValues.type,
  );
  const draftAmount = usePenaltyFeeDraftStore(
    (state) => state.draft?.amount ?? defaultValues.amount,
  );
  const amountEditable = draftType === "OTHER";
  const shownAmount = amountEditable
    ? draftAmount
    : (typeOptions.find((item) => item.value === draftType)?.amount ?? "");
  const totalToCollect =
    (Number(shownAmount) || 0) * selectedMembershipIds.length;

  const handleValuesChange = useCallback(
    (values: PenaltyFeeValues) => setDraftValues(values),
    [setDraftValues],
  );

  const fields: FieldConfig<PenaltyFeeValues>[] = [
    { name: "type", element: FeeTypeField, props: { options: typeOptions } },
    {
      name: "dueDate",
      element: AmountDueDateField,
      props: {
        amountEditable,
        amountValue: shownAmount,
        amountError,
        bottomSheetInput: bottomSheetMode,
        onAmountChange: (next: string) => {
          setAmountError("");
          formRef.current?.setValue("amount", next);
        },
      },
    },
    {
      name: "reason",
      element: TextArea,
      props: {
        label: translateKey(
          en.edir.contributions.reason2,
          "edir.contributions.reason2",
        ),
        placeholder: translateKey(
          en.edir.contributions.describeWhyThisFeeWasRecorded,
        ),
        mode: textInputMode.OUTLINE,
        numberOfLines: 3,
        maxLength: 1000,
        bottomSheetInput: bottomSheetMode,
      },
    },
  ];

  async function save(values: PenaltyFeeValues) {
    setError("");
    if (selectedMembershipIds.length === 0) {
      setError(translateKey(en.edir.contributions.selectAtLeastOneMember));
      return;
    }
    const custom = values.type.startsWith(customPrefix)
      ? customObligationAmounts.find(
          (item) => item.id === values.type.slice(customPrefix.length),
        )
      : undefined;
    const option = typeOptions.find((item) => item.value === values.type);
    const parsed = EdirValidation.OneOffObligationCreate.safeParse({
      membershipIds: selectedMembershipIds,
      type: custom ? "OTHER" : values.type,
      ...(custom
        ? { customAmountId: custom.id, customAmountGroup: "OBLIGATION" }
        : {}),
      reason: values.reason.trim(),
      amount:
        values.type === "OTHER" ? values.amount.trim() : (option?.amount ?? ""),
      currency: "ETB",
      dueDate: values.dueDate,
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          translateKey(en.edir.contributions.reviewThePenaltyFeeDetails),
      );
      return;
    }
    setSaving(true);
    try {
      await createObligation(scope, parsed.data);
      const count = selectedMembershipIds.length;
      Toast.show({
        type: "success",
        text1: i18n.t(
          translateKey(
            count === 1
              ? en.edir.contributions.penaltyFeeRecordedForOneMember
              : en.edir.contributions.penaltyFeeRecordedForMultipleMembers,
          ),
          { count },
        ),
      });
      await onDone();
      clearDraft();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  function confirmSave(values: PenaltyFeeValues) {
    setError("");
    if (
      values.type === "OTHER" &&
      (!amountPattern.test(values.amount.trim()) || Number(values.amount) <= 0)
    ) {
      setAmountError(
        translateKey(en.edir.contributions.enterAnAmountGreaterThanZero),
      );
      return;
    }
    if (selectedMembershipIds.length === 0) {
      setError(translateKey(en.edir.contributions.selectAtLeastOneMember));
      return;
    }

    const confirmationMessage =
      selectedMembershipIds.length === 1
        ? en.edir.contributions.confirmRecordPenaltyFeeForOneMember
        : en.edir.contributions.confirmRecordPenaltyFeeForMultipleMembers;
    openConfirmationModal({
      title: translateKey(en.edir.contributions.recordPenaltyFee),
      content: i18n.t(translateKey(confirmationMessage), {
        count: selectedMembershipIds.length,
      }),
      okButtonText: translateKey(en.edir.contributions.recordPenaltyFee),
      cancelButtonText: translateKey(en.common.cancel, "common.cancel"),
      onOk: () => void save(values),
      onCancel: () => {},
    });
    openModal({
      ...defaultModalProps,
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
  }

  return (
    <FormWrapper<PenaltyFeeValues>
      ref={formRef}
      headerTitle={translateKey(en.edir.contributions.addPenaltyFee)}
      headerShown={!bottomSheetMode}
      backInHeader={!bottomSheetMode}
      submitButtonPosition={bottomSheetMode ? "footer" : "header"}
      onValuesChange={handleValuesChange}
      keyboardAvoidingEnabled={!bottomSheetMode}
      cancelButtonTitle={onCancel ? translateKey(en.common.cancel) : undefined}
      onCancel={onCancel}
      defaultValues={defaultValues}
      schema={penaltyFeeSchema(typeOptions)}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.recordPenaltyFee)}
      loading={saving}
      disabled={saving}
      onSubmit={confirmSave}
      onSuccess={() => {}}
      onError={() => {}}
      bottomElement={
        <View style={styles.bottom}>
          <Text
            disableTranslation
            style={[styles.fieldLabel, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.common.members))}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setError("");
              onSelectMembers();
            }}
            style={[
              styles.membersRow,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <View
              style={[
                styles.membersIcon,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <UserPlus size={20} color={colors.primary} />
            </View>
            <View style={styles.membersCopy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.membersTitle, { color: colors.onSurface }]}
              >
                {selectedMembershipIds.length
                  ? i18n.t(
                      translateKey(
                        selectedMembershipIds.length === 1
                          ? en.edir.contributions.oneMemberSelected
                          : en.edir.contributions.multipleMembersSelected,
                      ),
                      { count: selectedMembershipIds.length },
                    )
                  : i18n.t(translateKey(en.edir.contributions.addMembers))}
              </Text>
              {selectedMembershipIds.length ? (
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[
                    styles.membersSub,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {i18n.t(
                    translateKey(
                      en.edir.contributions.reviewAndEditSelectedMembers,
                    ),
                  )}
                </Text>
              ) : null}
            </View>
            <ChevronRight size={18} color={colors.onSurfaceVariant} />
          </Pressable>
          <View
            style={[styles.total, { backgroundColor: colors.surfaceVariant }]}
          >
            <Text
              disableTranslation
              style={[styles.totalLabel, { color: colors.onSurfaceVariant }]}
            >
              {i18n.t(translateKey(en.edir.contributions.totalToCollect))}
            </Text>
            <Text
              disableTranslation
              style={[styles.totalValue, { color: colors.onSurface }]}
            >
              {`${totalToCollect.toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`}
            </Text>
          </View>
          {error ? (
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          ) : null}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  amountDue: { marginTop: 10, gap: 4 },
  amountDueRow: { flexDirection: "row", gap: 8, alignItems: "flex-end" },
  amountDueCell: { flex: 1, minWidth: 0 },
  fixedAmount: { gap: 6 },
  fieldLabel: { fontSize: scale(12), fontFamily: "PlusJakartaSansMedium" },
  fixedAmountBox: {
    height: 48,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  fixedAmountValue: { fontSize: scale(14) },
  fixedAmountUnit: { fontSize: scale(11.5) },
  bottom: { gap: 8, paddingTop: 4, paddingBottom: 8 },
  membersRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  membersIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  membersCopy: { flex: 1, minWidth: 0, gap: 1 },
  membersTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  membersSub: { fontSize: scale(11) },
  total: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  totalLabel: { fontSize: scale(12) },
  totalValue: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
});
