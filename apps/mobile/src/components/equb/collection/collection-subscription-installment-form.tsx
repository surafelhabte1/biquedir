import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { CreditCard } from "lucide-react-native";
import { Banner, IconTile } from "@/src/components/ui/design-kit";
import { StaticSelect } from "@/src/components/common/static-select";
import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { DateField } from "./collection-payment-form";
import {
  TextArea,
  textInputMode,
  TextInput,
} from "@/src/components/ui/text-inputs";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { z } from "zod";
import i18n from "@/i18n";
import type { EqubCollectionRounds } from "../../../../../../packages/contracts/src/equb";
import {
  SavingPaymentMethods,
  paymentMethodNeedsReference,
} from "../../../../../../packages/validation/src/equb";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { workspacePath } from "../workspace-data";
import { formatMoney } from "../workspace-shared";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type Installment = NonNullable<EqubCollectionRounds["subscriptionInstallment"]>;
type FormValues = {
  paymentMethod: (typeof SavingPaymentMethods)[number];
  paidAt: string;
  paymentReference: string;
  evidenceFileId: string;
  notes: string;
};

function currentPaymentDate() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function isSavingPaymentMethod(
  value: unknown,
): value is (typeof SavingPaymentMethods)[number] {
  return SavingPaymentMethods.some((method) => method === value);
}

function needsReference(value: unknown) {
  return isSavingPaymentMethod(value) && paymentMethodNeedsReference(value);
}

const formSchema = z
  .object({
    paymentMethod: z.enum(SavingPaymentMethods),
    paidAt: z.iso.date(),
    paymentReference: z.string().trim().max(200),
    evidenceFileId: z.string(),
    notes: z.string().trim().max(500),
  })
  .superRefine((values, context) => {
    if (
      paymentMethodNeedsReference(values.paymentMethod) &&
      !values.paymentReference
    ) {
      context.addIssue({
        code: "custom",
        path: ["paymentReference"],
        message: translateKey(
          en.equb.collection.enterTheTransactionReferenceForATransfer,
        ),
      });
    }
    if (
      values.evidenceFileId &&
      !z.uuid().safeParse(values.evidenceFileId).success
    ) {
      context.addIssue({
        code: "custom",
        path: ["evidenceFileId"],
        message: translateKey(en.equb.collection.chooseAValidEvidenceDocument),
      });
    }
  });

export function CollectionSubscriptionInstallmentForm({
  tenantId,
  workspaceId,
  cycleId,
  installment,
  paymentMethods,
  onCancel,
  onSaved,
}: {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  installment: Installment;
  paymentMethods: string[];
  onCancel: () => void;
  onSaved: () => void;
}) {
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const availableMethods = SavingPaymentMethods.filter((method) =>
    paymentMethods.includes(method),
  );
  const options = (
    availableMethods.length ? availableMethods : SavingPaymentMethods
  ).map((method) => ({
    value: method,
    label:
      method === "MOBILE_TRANSFER"
        ? translateKey(en.edir.contributions.mobileTransfer)
        : method === "BRANCH_TRANSFER"
          ? translateKey(en.edir.contributions.branchTransfer)
          : translateKey(en.edir.contributions.cash),
  }));
  const fields: FieldConfig<FormValues>[] = [
    {
      name: "paymentMethod",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.contributions.paymentMethod),
        placeholder: translateKey(en.equb.collection.choosePaymentMethod),
        options,
      },
    },
    {
      name: "paidAt",
      element: DateField,
      props: { label: translateKey(en.equb.collection.paymentDate) },
    },
    {
      name: "paymentReference",
      element: TextInput,
      props: {
        label: translateKey(en.edir.financialregister.transactionReference),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
      dependsOn: "paymentMethod",
      showIf: needsReference,
    },
    {
      name: "evidenceFileId",
      element: EvidenceUploadField,
      props: { tenantId, onUploadingChange: setUploadingEvidence },
      dependsOn: "paymentMethod",
      showIf: needsReference,
    },
    {
      name: "notes",
      element: TextArea,
      props: {
        label: translateKey(en.equb.collection.paymentNotes),
        mode: textInputMode.OUTLINE,
        maxLength: 500,
        numberOfLines: 3,
      },
    },
  ];

  async function save(values: FormValues) {
    setSaving(true);
    try {
      await apiRequest(
        `${workspacePath(tenantId, workspaceId)}/cycles/${encodeURIComponent(cycleId)}/savings/subscription-installments/submit`,
        {
          method: "POST",
          data: {
            installmentNo: installment.installmentNo,
            paymentMethod: values.paymentMethod,
            paidAt: values.paidAt,
            ...(values.paymentReference
              ? { paymentReference: values.paymentReference.trim() }
              : {}),
            ...(values.evidenceFileId
              ? { evidenceFileId: values.evidenceFileId }
              : {}),
            ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
          },
        },
      );
      await queryClient.invalidateQueries({
        queryKey: ["equb-collection", tenantId, workspaceId, cycleId],
      });
      Toast.show({
        type: "success",
        text1: i18n.t(
          translateKey(
            en.equb.collection.subscriptionPaymentSubmittedForReview,
          ),
          { number: installment.installmentNo },
        ),
      });
      onSaved();
    } catch (error) {
      Toast.show({
        type: "error",
        text1: translateKey(
          en.equb.collection.couldNotSubmitSubscriptionPayment,
        ),
        text2: getErrorMessage(
          error,
          translateKey(en.edir.governance.pleaseTryAgain),
        ),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<FormValues>
      headerTitle={translateKey(en.equb.collection.subscriptionPayment)}
      headerShown={false}
      defaultValues={{
        paymentMethod: availableMethods[0] ?? "CASH",
        paidAt: currentPaymentDate(),
        paymentReference: "",
        evidenceFileId: "",
        notes: installment.notes ?? "",
      }}
      schema={formSchema}
      fields={fields}
      topElement={
        <View style={{ gap: 10 }}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              padding: 14,
              borderRadius: 18,
              backgroundColor: colors.primary,
            }}
          >
            <IconTile icon={CreditCard} onHero size={40} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text
                disableTranslation
                style={{
                  color: colors.onPrimary,
                  opacity: 0.85,
                  fontSize: scale(10.5),
                }}
              >
                {i18n.t(
                  translateKey(en.equb.collection.subscriptionPaymentForRound),
                  { number: installment.installmentNo },
                )}
              </Text>
              <Text
                disableTranslation
                style={{
                  color: colors.onPrimary,
                  fontFamily: "PlusJakartaSansBold",
                  fontSize: scale(17),
                }}
              >
                {formatMoney(installment.amountEtb, "ETB")} ETB
              </Text>
            </View>
          </View>
          {installment.status === "REJECTED" && installment.reviewNote ? (
            <Banner tone="danger" message={installment.reviewNote} />
          ) : null}
        </View>
      }
      buttonTitle={translateKey(en.equb.collection.submitPaymentForReview)}
      cancelButtonTitle={translateKey(en.common.cancel, "common.cancel")}
      onCancel={onCancel}
      submitButtonPosition="footer"
      loading={saving || uploadingEvidence}
      disabled={saving || uploadingEvidence}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
    />
  );
}
