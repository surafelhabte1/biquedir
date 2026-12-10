import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import Button, { buttonMode } from "@/src/components/ui/button";
import {
  textInputMode,
  TextArea,
  TextInput,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ComponentProps } from "react";
import { z } from "zod";
import { View } from "react-native";
import type {
  EqubFinancialAmountSettings,
  EqubRoundMemberRow,
} from "../../../../../../packages/contracts/src/equb";
import { EqubPenaltyReasons } from "../../../../../../packages/validation/src/equb";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { workspacePath } from "../workspace-data";
import { useEqubAmountSettings } from "../setup/setup-data";
import { formatMoney, formatStatus } from "../workspace-shared";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type PenaltyFormValues = {
  penaltyType: string;
  customAmount: string;
  reason: string;
};

type PenaltyOption = { value: string; label: string; amount: string };
const CUSTOM_AMOUNT = "CUSTOM_AMOUNT";

const penaltySchema = (options: PenaltyOption[]) =>
  z
    .object({
      penaltyType: z
        .string()
        .min(1, translateKey(en.equb.collection.selectAPenaltyType)),
      customAmount: z.string(),
      reason: z
        .string()
        .trim()
        .min(1, translateKey(en.equb.collection.enterAReason))
        .max(500),
    })
    .superRefine(({ penaltyType, customAmount, reason }, context) => {
      const penalty = options.find((option) => option.value === penaltyType);
      if (
        penaltyType !== CUSTOM_AMOUNT &&
        penalty &&
        penalty.label.length + reason.length + 2 > 500
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reason"],
          message: translateKey(
            en.equb.collection
              .theReasonAndPenaltyTypeMustBe500CharactersOrFewer,
          ),
        });
      }
      if (
        penaltyType === CUSTOM_AMOUNT &&
        (!/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/.test(customAmount) ||
          Number(customAmount) <= 0)
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["customAmount"],
          message: translateKey(en.equb.collection.enterAValidPenaltyAmount),
        });
      }
    });

function getPenaltyOptions(
  settings: EqubFinancialAmountSettings | undefined,
): PenaltyOption[] {
  if (!settings) return [];

  const configuredReasons = EqubPenaltyReasons.map((reason) => ({
    value: reason,
    label: formatStatus(reason),
    amount: settings.penaltyAmounts[reason],
  }));
  const configuredCustomTypes = settings.customPenaltyAmounts.map((item) => ({
    value: `CUSTOM:${item.id}`,
    label: item.name,
    amount: item.amount,
  }));

  return [...configuredReasons, ...configuredCustomTypes].filter(
    (option) => Number(option.amount) > 0,
  );
}

type PenaltyTypeSelectProps = ComponentProps<typeof StaticSelect> & {
  onSelectionChanged?: (value: string) => void;
};

function PenaltyTypeSelect({
  onChangeText,
  onSelectionChanged,
  ...props
}: PenaltyTypeSelectProps) {
  return (
    <StaticSelect
      {...props}
      onChangeText={(value) => {
        onChangeText?.(value);
        onSelectionChanged?.(value);
      }}
    />
  );
}

export function CollectionPenaltyForm({
  tenantId,
  workspaceId,
  cycleId,
  member,
  onCancel,
  onSaved,
}: {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  member: EqubRoundMemberRow;
  suggestedPenalty?: string;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [selectedPenaltyType, setSelectedPenaltyType] = useState("");
  const { colors } = useTheme();
  const amountSettingsQuery = useEqubAmountSettings({ tenantId, workspaceId });
  const penaltyOptions = getPenaltyOptions(amountSettingsQuery.data);
  const allPenaltyOptions = [
    ...penaltyOptions,
    {
      value: CUSTOM_AMOUNT,
      label: translateKey(en.equb.collection.customPenaltyAmount),
      amount: "",
    },
  ];
  const selectedPenalty = penaltyOptions.find(
    (option) => option.value === selectedPenaltyType,
  );
  const fields: FieldConfig<PenaltyFormValues>[] = [
    {
      name: "penaltyType",
      element: PenaltyTypeSelect,
      props: {
        label: translateKey(en.equb.collection.penaltyType),
        placeholder: translateKey(
          en.equb.collection.selectAConfiguredPenaltyType,
        ),
        headerTitle: translateKey(en.equb.collection.selectPenaltyType),
        options: allPenaltyOptions.map((option) => ({
          value: option.value,
          label:
            option.value === CUSTOM_AMOUNT
              ? option.label
              : `${option.label} — ${formatMoney(option.amount, member.currency)} ${member.currency}`,
        })),
        onSelectionChanged: setSelectedPenaltyType,
      },
    },
    {
      name: "customAmount",
      element: TextInput,
      props: {
        label: translateKey(en.equb.collection.penaltyAmount),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
      dependsOn: "penaltyType",
      showIf: (value) => value === CUSTOM_AMOUNT,
    },
    {
      name: "reason",
      element: TextArea,
      props: {
        label: translateKey(en.common.reason, "common.reason"),
        mode: textInputMode.OUTLINE,
        maxLength: Math.max(1, 498 - (selectedPenalty?.label.length ?? 0)),
        numberOfLines: 3,
        style: { minHeight: 90, textAlignVertical: "top" },
      },
    },
  ];

  async function save(values: PenaltyFormValues) {
    const penalty = penaltyOptions.find(
      (option) => option.value === values.penaltyType,
    );
    if (values.penaltyType !== CUSTOM_AMOUNT && !penalty) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.collection.couldNotAddPenalty),
        text2: translateKey(en.equb.collection.selectAConfiguredPenaltyType2),
      });
      return;
    }
    const amount =
      values.penaltyType === CUSTOM_AMOUNT
        ? values.customAmount.trim()
        : penalty!.amount;
    const reason =
      values.penaltyType === CUSTOM_AMOUNT
        ? values.reason.trim()
        : `${penalty!.label}: ${values.reason.trim()}`;
    const obligationId = member.obligationIds[0];
    if (!obligationId) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.collection.couldNotAddPenalty),
        text2: translateKey(
          en.equb.collection.noRoundObligationIsLinkedToThisMember,
        ),
      });
      return;
    }
    setSaving(true);
    try {
      await apiRequest(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/obligations/${encodeURIComponent(obligationId)}/penalties`,
        {
          method: "POST",
          data: {
            amount,
            reason,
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
      Toast.show({
        type: "success",
        text1: translateKey(en.equb.collection.penaltyAdded),
      });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.collection.couldNotAddPenalty),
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
    <FormWrapper<PenaltyFormValues>
      headerTitle={translateKey(en.equb.collection.addPenalty)}
      headerShown={false}
      defaultValues={{ penaltyType: "", customAmount: "", reason: "" }}
      schema={penaltySchema(allPenaltyOptions)}
      fields={fields}
      topElement={
        <View
          style={{
            backgroundColor: colors.surfaceVariant,
            padding: 10,
            borderRadius: 8,
            gap: 8,
          }}
        >
          <Text
            disableTranslation
            style={{
              color: amountSettingsQuery.isError
                ? colors.error
                : colors.onSurfaceVariant,
              fontSize: scale(12),
              lineHeight: scale(16),
            }}
          >
            {amountSettingsQuery.isLoading
              ? translateKey(en.equb.collection.loadingConfiguredPenaltyTypes)
              : amountSettingsQuery.isError
                ? getErrorMessage(
                    amountSettingsQuery.error,
                    translateKey(
                      en.equb.collection.couldNotLoadConfiguredPenaltyTypes,
                    ),
                  )
                : penaltyOptions.length
                  ? translateKey(
                      en.equb.collection.selectAPresetOrCustomPenaltyAmount,
                    )
                  : translateKey(
                      en.equb.collection
                        .noConfiguredPenaltyAmountsUseCustomPenalty,
                    )}
          </Text>
          {amountSettingsQuery.isError ? (
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => void amountSettingsQuery.refetch()}
              loading={amountSettingsQuery.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          ) : null}
        </View>
      }
      bottomElement={
        selectedPenalty ? (
          <View
            style={{
              backgroundColor: colors.primaryContainer,
              borderRadius: 10,
              padding: 12,
              gap: 2,
            }}
          >
            <Text
              disableTranslation
              style={{
                color: colors.onPrimaryContainer,
                fontSize: scale(10),
              }}
            >
              {translateKey(en.equb.collection.calculatedPenaltyAmount)}
            </Text>
            <Text
              disableTranslation
              style={{
                color: colors.onPrimaryContainer,
                fontFamily: "PlusJakartaSansSemiBold",
                fontSize: scale(15),
              }}
            >
              {formatMoney(selectedPenalty.amount, member.currency)}{" "}
              {member.currency}
            </Text>
          </View>
        ) : null
      }
      buttonTitle={translateKey(en.equb.collection.addPenalty)}
      cancelButtonTitle={translateKey(en.equb.payout.back, "equb.payout.back")}
      onCancel={onCancel}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      buttonTitleStyle={{
        textTransform: "none",
        fontFamily: "PlusJakartaSansMedium",
        fontSize: scale(12),
      }}
    />
  );
}
