import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import Toast from "@/src/utils/toast";
import { useCallback, useEffect, useMemo, useState } from "react";
import { View } from "react-native";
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
        if (
          !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/.test(values.amount) ||
          Number(values.amount) <= 0
        ) {
          context.addIssue({
            code: "custom",
            path: ["amount"],
            message: translateKey(
              en.edir.contributions.enterAnAmountGreaterThanZero,
            ),
          });
        }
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
  onDone,
}: {
  scope: ContributionScope;
  members: ContributionMember[];
  obligationAmounts: Record<string, string>;
  customObligationAmounts: CustomObligationAmount[];
  initialValues?: PenaltyFeeValues;
  bottomSheetMode?: boolean;
  onSelectMembers: () => void;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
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

  const handleValuesChange = useCallback(
    (values: PenaltyFeeValues) => setDraftValues(values),
    [setDraftValues],
  );

  const fields: FieldConfig<PenaltyFeeValues>[] = [
    { name: "type", element: FeeTypeField, props: { options: typeOptions } },
    {
      name: "amount",
      element: TextInput,
      dependsOn: "type",
      showIf: (type) => type === "OTHER",
      props: {
        label: `${translateKey(en.common.amount)}`,
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
        bottomSheetInput: bottomSheetMode,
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
    {
      name: "dueDate",
      element: DateField,
      props: { label: translateKey(en.edir.contributions.dueDate) },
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
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
  }

  return (
    <FormWrapper<PenaltyFeeValues>
      headerTitle={translateKey(en.edir.contributions.addPenaltyFee)}
      headerShown={!bottomSheetMode}
      submitButtonPosition={bottomSheetMode ? "footer" : "header"}
      onValuesChange={handleValuesChange}
      defaultValues={defaultValues}
      schema={penaltyFeeSchema(typeOptions)}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.recordPenaltyFee)}
      loading={saving}
      disabled={saving}
      onSubmit={confirmSave}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <Text
          disableTranslation
          className="rounded-xl p-3"
          style={{
            fontSize: scale(12),
            backgroundColor: colors.surfaceVariant,
            color: colors.onSurfaceVariant,
          }}
        >
          {translateKey(
            en.edir
              .allActiveMembersAreSelectedInitiallyUnselectMembersWhoShouldNotReceiveThisFee,
          )}
        </Text>
      }
      bottomElement={
        <View style={{ gap: 8, paddingBottom: 8 }}>
          <Text
            disableTranslation
            style={{
              color: colors.onSurfaceVariant,
              fontSize: scale(12),
              textAlign: "center",
            }}
          >
            {i18n.t(
              translateKey(
                selectedMembershipIds.length === 1
                  ? en.edir.contributions.oneMemberSelected
                  : en.edir.contributions.multipleMembersSelected,
              ),
              { count: selectedMembershipIds.length },
            )}
          </Text>
          <Button
            title={translateKey(
              selectedMembershipIds.length > 0
                ? en.edir.contributions.reviewAndEditSelectedMembers
                : en.edir.contributions.addMembers,
            )}
            onPress={() => {
              setError("");
              onSelectMembers();
            }}
            mode={buttonMode.OUTLINE}
            style={{ marginBottom: 0 }}
            textColor={colors.primary}
          />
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
