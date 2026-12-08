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
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type CommitteeValues = { name: string; effectiveFrom: string };

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const fields: FieldConfig<CommitteeValues>[] = [
  {
    name: "name",
    element: TextInput,
    props: { label: translateKey(en.edir.governance.committeeName), mode: textInputMode.OUTLINE, maxLength: 200 },
  },
  {
    name: "effectiveFrom",
    element: DateField,
    props: { label: translateKey(en.edir.governance.effectiveFrom, "edir.governance.effectiveFrom") },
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
      Toast.show({ type: "success", text1: translateKey(en.edir.governance.committeeCreated) });
      router.back();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(en.edir.governance.couldNotCreateCommittee),
        text2: getErrorMessage(error, translateKey(en.edir.governance.pleaseTryAgain, "edir.governance.pleaseTryAgain")),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<CommitteeValues>
      headerTitle={translateKey(en.edir.governance.addCommittee)}
      defaultValues={{ name: "", effectiveFrom: today() }}
      schema={CommitteeCreate}
      fields={fields}
      buttonTitle={translateKey(en.edir.governance.createCommittee)}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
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
