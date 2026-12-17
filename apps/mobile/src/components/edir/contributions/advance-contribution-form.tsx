import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import { StaticSelect } from "@/src/components/common/static-select";
import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateField } from "../date-field";
import { TimeField } from "../time-field";
import {
  recordAdvancePayment,
  useInvalidateContributions,
  type ContributionScope,
} from "./contribution-data";
import { BottomSheetMemberSelectField } from "./member-select-field";
import {
  addisDateTimeIso,
  formatDate,
  formatEtb,
  isTransfer,
  localDate,
  localTime,
  paymentMethodOptions,
  type ContributionMember,
  type PaymentMethod,
} from "./types";

type AdvanceValues = {
  membershipIds: string[];
  paymentMethod: PaymentMethod;
  paidDate: string;
  paidTime: string;
  externalReference: string;
  evidenceFileId: string;
};

function advanceSchema() {
  return z
    .object({
      membershipIds: z
        .array(z.string())
        .min(
          1,
          translateKey(en.edir.contributions.selectAtLeastOneMember),
        ),
      paymentMethod: z.enum(["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"]),
      paidDate: z
        .string()
        .min(
          1,
          translateKey(
            en.edir.contributions.chooseTheDateThePaymentWasReceived,
          ),
        ),
      paidTime: z
        .string()
        .regex(
          /^([01]\d|2[0-3]):[0-5]\d$/,
          translateKey(en.edir.contributions.chooseATime),
        ),
      externalReference: z.string().trim().max(200),
      evidenceFileId: z.string(),
    })
    .superRefine((values, context) => {
      const paidAt = addisDateTimeIso(values.paidDate, values.paidTime);
      if (paidAt && Date.parse(paidAt) > Date.now()) {
        context.addIssue({
          code: "custom",
          path: ["paidDate"],
          message: translateKey(
            en.edir.contributions.thePaymentCannotBeReceivedInTheFuture,
          ),
        });
      }
    });
}

export function AdvanceContributionForm({
  scope,
  members,
  amount,
  nextDate,
}: {
  scope: ContributionScope;
  members: ContributionMember[];
  amount: string;
  nextDate: string;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const invalidate = useInvalidateContributions(scope);
  const selectableMembers = members.map((member) => ({
    ...member,
    caption: formatEtb(amount),
  }));
  const fields: FieldConfig<AdvanceValues>[] = [
    {
      name: "membershipIds",
      element: BottomSheetMemberSelectField,
      props: { members: selectableMembers },
    },
    {
      name: "paymentMethod",
      element: StaticSelect,
      props: {
        label: translateKey(en.edir.contributions.paymentMethod),
        placeholder: translateKey(en.edir.contributions.selectAPaymentMethod),
        headerTitle: translateKey(en.edir.contributions.selectPaymentMethod),
        options: paymentMethodOptions,
      },
    },
    {
      name: "paidDate",
      element: DateField,
      props: { label: translateKey(en.edir.contributions.receivedOn) },
    },
    {
      name: "paidTime",
      element: TimeField,
      props: { label: translateKey(en.edir.contributions.receivedAt) },
    },
    {
      name: "externalReference",
      element: TextInput,
      dependsOn: "paymentMethod",
      showIf: (method) => isTransfer(String(method)),
      props: {
        label: translateKey(en.edir.contributions.transactionIdOptional),
        placeholder: translateKey(en.edir.contributions.eGTxn123456),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
    },
    {
      name: "evidenceFileId",
      element: EvidenceUploadField,
      dependsOn: "paymentMethod",
      showIf: (method) => isTransfer(String(method)),
      props: { tenantId: scope.tenantId, onUploadingChange: setUploading },
    },
  ];

  async function submit(values: AdvanceValues) {
    setError("");
    const transfer = isTransfer(values.paymentMethod);
    const payload = {
      membershipIds: values.membershipIds,
      paymentMethod: values.paymentMethod,
      paidAt: addisDateTimeIso(values.paidDate, values.paidTime),
      externalReference: transfer ? values.externalReference.trim() : "",
      ...(transfer && values.evidenceFileId
        ? { evidenceFileId: values.evidenceFileId }
        : {}),
    };
    const parsed =
      EdirValidation.NextContributionAdvanceCreate.safeParse(payload);
    if (!parsed.success) {
      setError(
        translateKey(en.edir.contributions.reviewAdvancePaymentDetails),
      );
      return;
    }

    setSaving(true);
    try {
      const result = await recordAdvancePayment(scope, parsed.data);
      Toast.show({
        type: "success",
        text1: i18n.t(
          translateKey(en.edir.contributions.advancePaymentsRecorded),
          {
            count: result?.createdCount ?? parsed.data.membershipIds.length,
          },
        ),
      });
      await invalidate();
      router.back();
    } catch {
      const message = translateKey(
        en.edir.contributions.couldNotRecordAdvancePayment,
      );
      setError(message);
      Toast.show({ type: "error", text1: message });
    } finally {
      setSaving(false);
    }
  }

  const now = new Date();
  return (
    <FormWrapper<AdvanceValues>
      headerTitle={translateKey(en.edir.contributions.collectInAdvance)}
      defaultValues={{
        membershipIds: [],
        paymentMethod: "CASH",
        paidDate: localDate(now),
        paidTime: localTime(now),
        externalReference: "",
        evidenceFileId: "",
      }}
      schema={advanceSchema()}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.recordAdvancePayment)}
      loading={saving}
      disabled={saving || uploading}
      onSubmit={(values) => void submit(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <View
          style={{
            borderRadius: 12,
            padding: 12,
            gap: 5,
            backgroundColor: colors.surfaceVariant,
          }}
        >
          <Text
            disableTranslation
            style={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            {translateKey(en.edir.contributions.nextContribution)}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(en.edir.contributions.dueDate)} {formatDate(nextDate)}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(en.edir.contributions.amountPerMember)}{" "}
            {formatEtb(amount)}
          </Text>
        </View>
      }
      bottomElement={
        <View style={{ paddingBottom: 24 }}>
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
