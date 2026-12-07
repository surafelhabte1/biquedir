import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import {
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { createCommittee } from "../data";
import { DateField } from "../date-field";
import { CommitteeCreate } from "../../../../../../packages/validation/src/edir";

type CommitteeValues = { name: string; effectiveFrom: string };

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const fields: FieldConfig<CommitteeValues>[] = [
  {
    name: "name",
    element: TextInput,
    props: { label: "Committee name", mode: textInputMode.OUTLINE, maxLength: 200 },
  },
  {
    name: "effectiveFrom",
    element: DateField,
    props: { label: "Effective from" },
  },
];

export function GovernanceCommitteeForm({
  tenantId,
  workspaceId,
}: {
  tenantId: string;
  workspaceId: string;
}) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);

  async function save(values: CommitteeValues) {
    setSaving(true);
    try {
      await createCommittee(tenantId, workspaceId, values);
      await queryClient.invalidateQueries({
        queryKey: ["edir-governance", tenantId, workspaceId],
      });
      Toast.show({ type: "success", text1: "Committee created." });
      router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: "Could not create committee",
        text2: getErrorMessage(error, "Please try again."),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<CommitteeValues>
      headerTitle="Add committee"
      defaultValues={{ name: "", effectiveFrom: today() }}
      schema={CommitteeCreate}
      fields={fields}
      buttonTitle="Create committee"
      cancelButtonTitle="Cancel"
      onCancel={() => router.back()}
      submitButtonPosition="footer"
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
    />
  );
}
