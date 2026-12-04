import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import {
  textInputMode,
  TextArea,
  TextInput,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import type { EqubRoundMemberRow } from "../../../../../../packages/contracts/src/equb";
import { apiRequest } from "@/src/services/api";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { workspacePath } from "../workspace-data";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";

type PenaltyFormValues = {
  amount: string;
  reason: string;
};

const penaltySchema = z.object({
  amount: z
    .string()
    .refine(
      (value) =>
        value === "" ||
        (/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/.test(value) &&
          Number(value) > 0),
      "Enter a valid penalty amount.",
    ),
  reason: z.string().trim().min(1, "Enter a reason.").max(500),
});

const fields: FieldConfig<PenaltyFormValues>[] = [
  {
    name: "amount",
    element: TextInput,
    props: {
      label: "Penalty amount (optional)",
      mode: textInputMode.OUTLINE,
      keyboardType: "decimal-pad",
    },
  },
  {
    name: "reason",
    element: TextArea,
    props: {
      label: "Reason",
      mode: textInputMode.OUTLINE,
      maxLength: 500,
      numberOfLines: 3,
      style: { minHeight: 90, textAlignVertical: "top" },
    },
  },
];

export function CollectionPenaltyForm({
  tenantId,
  workspaceId,
  cycleId,
  member,
  suggestedPenalty,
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

  async function save(values: PenaltyFormValues) {
    const cycleParticipationId = member.cycleParticipationIds[0];
    if (!cycleParticipationId) {
      Toast.show({
        type: "error",
        text1: "Could not add penalty",
        text2: "No cycle participation is linked to this member.",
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
            cycleParticipationId,
            ...(values.amount.trim() ? { amount: values.amount.trim() } : {}),
            reason: values.reason.trim(),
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

  const { colors } = useTheme();

  return (
    <FormWrapper<PenaltyFormValues>
      headerTitle="Add penalty"
      headerShown={false}
      defaultValues={{ amount: suggestedPenalty ?? "", reason: "" }}
      schema={penaltySchema}
      fields={fields}
      topElement={
        <Text
          disableTranslation
          style={{
            backgroundColor: colors.surfaceVariant,
            padding: 10,
            borderRadius: 8,
            color: colors.onSurfaceVariant,
            fontSize: scale(12),
            lineHeight: scale(16),
          }}
        >
          {suggestedPenalty
            ? `Leave the amount blank to use the cycle suggestion (${suggestedPenalty})`
            : "Enter a penalty amount and explain why it applies."}
        </Text>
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
