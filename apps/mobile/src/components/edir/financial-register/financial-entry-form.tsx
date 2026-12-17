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
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { isAxiosError } from "axios";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";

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
  const { t } = useTranslation();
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
          {
            value: "DONATION",
            label: translateKey(
              en.edir.amountsettings.donation,
              "edir.amountsettings.donation",
            ),
          },
          {
            value: "GRANT",
            label: translateKey(
              en.edir.financialregister.grant,
              "edir.financialregister.grant",
            ),
          },
          {
            value: "OTHER_INCOME",
            label: translateKey(en.edir.financialregister.otherIncome),
          },
        ]
      : [
          {
            value: "BENEFIT_SUPPORT",
            label: translateKey(en.edir.financialregister.memberSupport),
          },
          {
            value: "MEETING",
            label: translateKey(
              en.edir.financialregister.meeting,
              "edir.financialregister.meeting",
            ),
          },
          {
            value: "OPERATIONS",
            label: translateKey(
              en.edir.financialregister.operations,
              "edir.financialregister.operations",
            ),
          },
          {
            value: "OTHER_EXPENSE",
            label: translateKey(en.edir.financialregister.otherExpense),
          },
        ];
  const fields: FieldConfig<EntryFormValues>[] = [
    {
      name: "category",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.financialregister.category),
        placeholder: translateKey(en.edir.financialregister.selectACategory),
        options: categories,
      },
    },
    {
      name: "amount",
      element: TextInput,
      props: {
        label: translateKey(en.edir.financialregister.amountEtb),
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "occurredAt",
      element: DateTimeField,
      props: {
        label: translateKey(
          direction === "INCOME"
            ? en.edir.financialregister.dateReceived
            : en.edir.financialregister.dateIncurred,
        ),
        timeZone: "Africa/Addis_Ababa",
      },
    },
    {
      name: "description",
      element: TextArea,
      props: {
        label: translateKey(en.edir.financialregister.description),
        mode: textInputMode.OUTLINE,
        numberOfLines: 3,
        maxLength: 500,
      },
    },
    {
      name: "paymentMethod",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.financialregister.paymentMethod),
        placeholder: translateKey(en.edir.contributions.selectAPaymentMethod),
        options: PaymentMethodValues.map((value) => ({
          value,
          label:
            value === "MOBILE_TRANSFER"
              ? translateKey(en.edir.contributions.mobileTransfer)
              : value === "BRANCH_TRANSFER"
                ? translateKey(en.edir.contributions.branchTransfer)
                : translateKey(en.edir.contributions.cash),
        })),
      },
    },
    {
      name: "reference",
      element: TextInput,
      props: {
        label: translateKey(
          en.edir.financialregister.transactionReferenceOptional,
        ),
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
      setError(
        parsed.error.issues[0]?.message ??
          t(
            translateKey(en.edir.financialregister.reviewTheEntryDetails),
          ),
      );
      return;
    }

    setSaving(true);
    try {
      await apiRequest(
        `/api/edir/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/financial-register`,
        { method: "POST", data: parsed.data },
      );
    } catch (submitError) {
      setSaving(false);
      if (isAxiosError(submitError) && submitError.response?.status === 403) {
        setError(
          t(
            translateKey(
              en.edir.financialregister.youDoNotHavePermissionToRecordEntries,
            ),
          ),
        );
        return;
      }
      const message = getErrorMessage(
        submitError,
        t(
          translateKey(en.edir.financialregister.couldNotRecordEntry),
        ),
      );
      setError(
        message ===
          "Upload a valid evidence document for non-cash transactions."
          ? t(
              translateKey(
                en.edir.financialregister.nonCashEvidenceRequired,
              ),
            )
          : message,
      );
      return;
    }

    setSaving(false);
    closeBottomSheet();
    Toast.show({
      type: "success",
      text1: t(
        translateKey(
          direction === "INCOME"
            ? en.edir.financialregister.incomeRecorded
            : en.edir.financialregister.expenseRecorded,
        ),
      ),
    });
    try {
      await onSaved();
    } catch (refreshError) {
      Toast.show({
        type: "error",
        text1: t(
          translateKey(en.edir.financialregister.entrySavedRegisterRefreshFailed),
        ),
        text2: getErrorMessage(
          refreshError,
          t(
            translateKey(en.edir.financialregister.weCouldntLoadThisRegister),
          ),
        ),
      });
    }
  }

  return (
    <View className="flex-1 px-1 pb-4">
      <FormWrapper<EntryFormValues>
        headerTitle={t(
          translateKey(
            direction === "INCOME"
              ? en.edir.financialregister.recordIncome
              : en.edir.financialregister.recordExpense,
          ),
        )}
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
        buttonTitle={translateKey(
          direction === "INCOME"
            ? en.edir.financialregister.recordIncome
            : en.edir.financialregister.recordExpense,
        )}
        cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
        onCancel={onCancel}
        submitButtonPosition="footer"
        loading={saving}
        disabled={saving || uploadingEvidence}
        onSubmit={(values) => void save(values)}
        onSuccess={() => {}}
        onError={() => {}}
        formatFieldError={(message) =>
          message ===
          "Upload a valid evidence document for non-cash transactions."
            ? t(
                translateKey(
                  en.edir.financialregister.nonCashEvidenceRequired,
                ),
              )
            : message
        }
      />
    </View>
  );
}
