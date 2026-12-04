import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import Button, { buttonMode } from "@/src/components/ui/button";
import {
  textInputMode,
  TextArea,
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

type PenaltyFormValues = {
  penaltyType: string;
  reason: string;
};

type PenaltyOption = { value: string; label: string; amount: string };

const penaltySchema = (options: PenaltyOption[]) =>
  z
    .object({
      penaltyType: z.string().min(1, "Select a penalty type."),
      reason: z.string().trim().min(1, "Enter a reason.").max(500),
    })
    .superRefine(({ penaltyType, reason }, context) => {
      const penalty = options.find((option) => option.value === penaltyType);
      if (penalty && penalty.label.length + reason.length + 2 > 500) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reason"],
          message: "The reason and penalty type must be 500 characters or fewer.",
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
  const selectedPenalty = penaltyOptions.find(
    (option) => option.value === selectedPenaltyType,
  );
  const fields: FieldConfig<PenaltyFormValues>[] = [
    {
      name: "penaltyType",
      element: PenaltyTypeSelect,
      props: {
        label: "Penalty type",
        placeholder: "Select a configured penalty type",
        headerTitle: "Select penalty type",
        options: penaltyOptions.map((option) => ({
          value: option.value,
          label: `${option.label} — ${formatMoney(option.amount, member.currency)} ${member.currency}`,
        })),
        onSelectionChanged: setSelectedPenaltyType,
      },
    },
    {
      name: "reason",
      element: TextArea,
      props: {
        label: "Reason",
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
    if (!penalty) {
      Toast.show({
        type: "error",
        text1: "Could not add penalty",
        text2: "Select a configured penalty type.",
      });
      return;
    }
    const obligationId = member.obligationIds[0];
    if (!obligationId) {
      Toast.show({
        type: "error",
        text1: "Could not add penalty",
        text2: "No round obligation is linked to this member.",
      });
      return;
    }
    setSaving(true);
    try {
      await apiRequest(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/penalties`,
        {
          method: "POST",
          data: {
            obligationId,
            amount: penalty.amount,
            reason: `${penalty.label}: ${values.reason.trim()}`,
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
      Toast.show({ type: "success", text1: "Penalty added" });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Could not add penalty",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<PenaltyFormValues>
      headerTitle="Add penalty"
      headerShown={false}
      defaultValues={{ penaltyType: "", reason: "" }}
      schema={penaltySchema(penaltyOptions)}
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
              ? "Loading configured penalty types..."
              : amountSettingsQuery.isError
                ? getErrorMessage(
                    amountSettingsQuery.error,
                    "Could not load configured penalty types.",
                  )
                : penaltyOptions.length
                  ? "Select a configured penalty type. Its amount will be applied automatically."
                  : "No penalty types have configured amounts. Add a penalty amount in Equb settings first."}
          </Text>
          {amountSettingsQuery.isError ? (
            <Button
              title="Try again"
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
              Calculated penalty amount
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
      buttonTitle="Add penalty"
      cancelButtonTitle="Back"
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
