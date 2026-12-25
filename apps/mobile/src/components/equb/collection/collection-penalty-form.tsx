import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import Button, { buttonMode } from "@/src/components/ui/button";
import { textInputMode, TextInput } from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { StyleSheet, View } from "react-native";
import { Circle, CircleDot } from "lucide-react-native";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import type {
  EqubFinancialAmountSettings,
  EqubRoundMemberRow,
  EqubSavingPenalty,
} from "../../../../../../packages/contracts/src/equb";
import { EqubPenaltyReasons } from "../../../../../../packages/validation/src/equb";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { workspacePath } from "../workspace-data";
import { useEqubAmountSettings } from "../setup/setup-data";
import { formatMoney, formatStatus } from "../workspace-shared";
import { Banner } from "@/src/components/ui/design-kit";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type PenaltyFormValues = {
  penaltyType: string;
  customAmount: string;
  reason: string;
};

type PenaltyOption = { value: string; label: string; amount: string };
const CUSTOM_AMOUNT = "CUSTOM_AMOUNT";

const penaltySchema = () =>
  z
    .object({
      penaltyType: z
        .string()
        .min(1, translateKey(en.equb.collection.selectAPenaltyType)),
      customAmount: z.string(),
      reason: z.string().max(500),
    })
    .superRefine(({ penaltyType, customAmount, reason }, context) => {
      // A custom penalty needs a reason; preset types use their name.
      if (penaltyType === CUSTOM_AMOUNT && !reason.trim()) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reason"],
          message: translateKey(en.equb.collection.enterAReason),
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

/** Penalty type as a radio card list (same options and value as the select). */
function PenaltyTypeRadioList({
  label,
  options,
  value,
  onChangeText,
  onSelectionChanged,
  errorMessage,
}: {
  label: string;
  options: {
    value: string;
    label: string;
    amount?: string;
    disabled?: boolean;
  }[];
  value?: string;
  onChangeText?: (value: string) => void;
  onSelectionChanged?: (value: string) => void;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6, marginBottom: 4 }}>
      <Text
        disableTranslation
        style={{
          color: colors.onSurface,
          fontSize: scale(12),
          fontFamily: "PlusJakartaSansSemiBold",
        }}
      >
        {label}
      </Text>
      <View
        accessibilityRole="radiogroup"
        style={{
          borderWidth: 1,
          borderColor: errorMessage ? colors.error : colors.outlineVariant,
          borderRadius: 14,
          backgroundColor: colors.surface,
          paddingHorizontal: 12,
        }}
      >
        {options.map((option, index) => {
          const selected = option.value === value;
          const RadioIcon = selected ? CircleDot : Circle;
          return (
            <TouchableOpacity
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled: option.disabled }}
              disabled={option.disabled}
              onPress={() => {
                if (option.disabled) return;
                onChangeText?.(option.value);
                onSelectionChanged?.(option.value);
              }}
              style={{
                opacity: option.disabled ? 0.45 : 1,
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                minHeight: 42,
                borderBottomWidth:
                  index === options.length - 1 ? 0 : StyleSheet.hairlineWidth,
                borderBottomColor: colors.outlineVariant,
              }}
            >
              <RadioIcon
                size={18}
                color={selected ? colors.primary : colors.outline}
              />
              <Text
                disableTranslation
                numberOfLines={2}
                style={{
                  flex: 1,
                  color: colors.onSurface,
                  fontSize: scale(11.5),
                  fontFamily: "PlusJakartaSansSemiBold",
                }}
              >
                {option.label}
                {option.disabled
                  ? ` · ${i18n.t(translateKey(en.equb.collection.penaltyAlreadyAdded))}`
                  : ""}
              </Text>
              {option.amount ? (
                <Text
                  disableTranslation
                  style={{
                    color: colors.onSurface,
                    fontSize: scale(11.5),
                    fontFamily: "PlusJakartaSansBold",
                  }}
                >
                  {option.amount}
                </Text>
              ) : null}
            </TouchableOpacity>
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

export function CollectionPenaltyForm({
  tenantId,
  workspaceId,
  cycleId,
  member,
  onCancel,
  onSaved,
  embedded = false,
  existingPenalties = [],
}: {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  member: EqubRoundMemberRow;
  suggestedPenalty?: string;
  onCancel: () => void;
  onSaved: () => void;
  /** Render inside a bottom sheet (no scroll container, no own header). */
  embedded?: boolean;
  /** The member's penalties; a type they already have (not waived) can't be added again. */
  existingPenalties?: EqubSavingPenalty[];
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
  // Penalty reasons are stored as "Type: description"; the type is the option label.
  const appliedPenaltyTypes = new Set(
    existingPenalties
      .filter((penalty) => penalty.status !== "WAIVED")
      .map((penalty) => {
        const separator = penalty.reason.indexOf(":");
        return (separator < 0 ? "" : penalty.reason.slice(0, separator))
          .trim()
          .toLocaleLowerCase();
      })
      .filter(Boolean),
  );
  const isPenaltyApplied = (option: PenaltyOption) =>
    option.value !== CUSTOM_AMOUNT &&
    appliedPenaltyTypes.has(option.label.trim().toLocaleLowerCase());
  const selectedPenalty = penaltyOptions.find(
    (option) => option.value === selectedPenaltyType,
  );
  const fields: FieldConfig<PenaltyFormValues>[] = [
    {
      name: "penaltyType",
      element: PenaltyTypeRadioList,
      props: {
        label: translateKey(en.equb.collection.penaltyType),
        options: allPenaltyOptions.map((option) => ({
          value: option.value,
          label: option.label,
          amount:
            option.value === CUSTOM_AMOUNT
              ? undefined
              : `${formatMoney(option.amount, member.currency)} ${member.currency}`,
          disabled: isPenaltyApplied(option),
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
      element: TextInput,
      props: {
        label: translateKey(en.common.reason, "common.reason"),
        mode: textInputMode.OUTLINE,
        maxLength: 500,
      },
      dependsOn: "penaltyType",
      showIf: (value) => value === CUSTOM_AMOUNT,
    },
  ];

  async function save(values: PenaltyFormValues) {
    const penalty = penaltyOptions.find(
      (option) => option.value === values.penaltyType,
    );
    if (penalty && isPenaltyApplied(penalty)) {
      Toast.show({
        type: "error",
        text1: translateKey(en.equb.collection.couldNotAddPenalty),
        text2: translateKey(en.equb.collection.penaltyAlreadyAdded),
      });
      return;
    }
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
    // Custom penalties send the entered reason; preset types send their name in
    // the existing "Type: description" form (the API requires a reason).
    const reason =
      values.penaltyType === CUSTOM_AMOUNT
        ? values.reason.trim()
        : `${penalty!.label}:`;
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
      embedded={embedded}
      schema={penaltySchema()}
      fields={fields}
      topElement={
        amountSettingsQuery.isLoading ||
        amountSettingsQuery.isError ||
        !penaltyOptions.length ? (
          <View style={{ gap: 12 }}>
            <Banner
              tone={amountSettingsQuery.isError ? "danger" : "primary"}
              message={
                amountSettingsQuery.isLoading
                  ? translateKey(
                      en.equb.collection.loadingConfiguredPenaltyTypes,
                    )
                  : amountSettingsQuery.isError
                    ? getErrorMessage(
                        amountSettingsQuery.error,
                        translateKey(
                          en.equb.collection.couldNotLoadConfiguredPenaltyTypes,
                        ),
                      )
                    : translateKey(
                        en.equb.collection
                          .noConfiguredPenaltyAmountsUseCustomPenalty,
                      )
              }
            />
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
        ) : undefined
      }
      bottomElement={
        selectedPenalty ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              backgroundColor: colors.secondaryContainer,
              borderRadius: 12,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
          >
            <Text
              disableTranslation
              style={{
                flexShrink: 1,
                color: colors.onSurfaceVariant,
                fontSize: scale(11),
              }}
            >
              {translateKey(en.equb.collection.calculatedPenaltyAmount)}
            </Text>
            <Text
              disableTranslation
              style={{
                color: colors.onSurface,
                fontFamily: "PlusJakartaSansBold",
                fontSize: scale(12),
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
