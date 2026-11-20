import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { StaticSelect } from "@/src/components/common/static-select";
import { DateTimeField } from "@/src/components/edir/date-time-field";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { apiRequest } from "@/src/services/api";
import { FinancialEntryCreate } from "../../../../../../packages/validation/src/edir";
import { PaymentMethodValues } from "../../../../../../packages/validation/src/finance";
import type { FinancialDirection } from "../../common/financial-register/types";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { z } from "zod";

type EntryFormValues = {
  direction: FinancialDirection;
  category: string;
  paymentMethod: (typeof PaymentMethodValues)[number];
  evidenceFileId: string | null;
  description: string;
  amount: string;
  occurredAt: string;
  reference: string;
};

const entryFormSchema = z.preprocess((input) => {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return input;
  }
  const values = input as Record<string, unknown>;
  return {
    ...values,
    evidenceFileId: values.evidenceFileId || null,
  };
}, FinancialEntryCreate);

function FinancialEvidenceUpload({
  tenantId,
  value,
  onChangeText,
  error,
  errorMessage,
  onUploadingChange,
}: {
  tenantId: string;
  onUploadingChange?: (uploading: boolean) => void;
  value?: string | null;
  onChangeText?: (value: string | null) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  return (
    <EvidenceUploadField
      tenantId={tenantId}
      onUploadingChange={onUploadingChange}
      value={value ?? undefined}
      onChangeText={(fileId) => onChangeText?.(fileId || null)}
      error={error}
      errorMessage={errorMessage}
    />
  );
}

function currentDateTime() {
  return new Date().toISOString();
}

export function FinancialEntryForm({
  tenantId,
  workspaceId,
  direction,
  onSaved,
  onCancel,
}: {
  tenantId: string;
  workspaceId: string;
  direction: FinancialDirection;
  onSaved: () => Promise<void>;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [saving, setSaving] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [error, setError] = useState("");
  const categories =
    direction === "INCOME"
      ? [
          { value: "DONATION", label: "Donation" },
          { value: "GRANT", label: "Grant" },
          { value: "OTHER_INCOME", label: "Other income" },
        ]
      : [
          { value: "BENEFIT_SUPPORT", label: "Member support" },
          { value: "MEETING", label: "Meeting" },
          { value: "OPERATIONS", label: "Operations" },
          { value: "OTHER_EXPENSE", label: "Other expense" },
        ];
  const fields: FieldConfig<EntryFormValues>[] = [
    {
      name: "category",
      element: StaticSelect,
      props: {
        label: "Category",
        placeholder: "Select a category",
        options: categories,
      },
    },
    {
      name: "amount",
      element: TextInput,
      props: {
        label: "Amount (ETB)",
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "occurredAt",
      element: DateTimeField,
      props: {
        label: direction === "INCOME" ? "Date received" : "Date incurred",
      },
    },
    {
      name: "description",
      element: TextArea,
      props: {
        label: "Description",
        mode: textInputMode.OUTLINE,
        numberOfLines: 3,
        maxLength: 500,
      },
    },
    {
      name: "paymentMethod",
      element: StaticSelect,
      props: {
        label: "Payment method",
        placeholder: "Select a payment method",
        options: PaymentMethodValues.map((value) => ({
          value,
          label:
            value === "MOBILE_TRANSFER"
              ? "Mobile transfer"
              : value === "BRANCH_TRANSFER"
                ? "Branch transfer"
                : "Cash",
        })),
      },
    },
    {
      name: "reference",
      element: TextInput,
      props: {
        label: "Transaction reference (optional)",
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
      dependsOn: "paymentMethod",
      showIf: (value) => value !== "CASH",
    },
    {
      name: "evidenceFileId",
      element: FinancialEvidenceUpload,
      props: { tenantId, onUploadingChange: setUploadingEvidence },
      dependsOn: "paymentMethod",
      showIf: (value) => value !== "CASH",
    },
  ];

  async function save(values: EntryFormValues) {
    setError("");
    const parsed = FinancialEntryCreate.safeParse({
      ...values,
      evidenceFileId: values.evidenceFileId || null,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Review the entry details.");
      return;
    }

    setSaving(true);
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/financial-register`,
        { method: "POST", data: parsed.data },
      );
      await onSaved();
      closeBottomSheet();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : `Could not record ${direction.toLocaleLowerCase()}.`,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <View className="flex-1 px-1 pb-4">
      <FormWrapper<EntryFormValues>
        headerTitle={`Record ${direction === "INCOME" ? "income" : "expense"}`}
        headerShown={false}
        defaultValues={{
          direction,
          category: "",
          paymentMethod: "CASH",
          evidenceFileId: null,
          description: "",
          amount: "",
          occurredAt: currentDateTime(),
          reference: "",
        }}
        schema={entryFormSchema}
        fields={fields}
        bottomElement={
          error ? (
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          ) : undefined
        }
        buttonTitle={`Record ${direction === "INCOME" ? "income" : "expense"}`}
        cancelButtonTitle="Cancel"
        onCancel={onCancel}
        submitButtonPosition="footer"
        loading={saving}
        disabled={saving || uploadingEvidence}
        onSubmit={(values) => void save(values)}
        onSuccess={() => {}}
        onError={() => {}}
      />
    </View>
  );
}
