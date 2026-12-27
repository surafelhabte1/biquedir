import { EvidenceUploadField } from "@/src/components/common/evidence-upload-field";
import {
  FormWrapper,
  type FieldConfig,
  type FormWrapperRef,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import {
  recordAdvancePayment,
  useInvalidateContributions,
  type ContributionScope,
} from "./contribution-data";
import { SelectedMembersSummaryField } from "./member-select-field";
import { PaymentMethodSegment } from "./payment-method-segment";
import { ReceivedDateTimeField } from "./received-date-time-field";
import {
  addisDateTimeIso,
  formatDate,
  formatEtb,
  isTransfer,
  localDate,
  localTime,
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
        .min(1, translateKey(en.edir.contributions.selectAtLeastOneMember)),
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
      if (
        isTransfer(values.paymentMethod) &&
        !values.externalReference.trim()
      ) {
        context.addIssue({
          code: "custom",
          path: ["externalReference"],
          message: translateKey(en.edir.contributions.transactionIdRequired),
        });
      }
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
  const formRef = useRef<FormWrapperRef<AdvanceValues>>(null);
  const [now] = useState(() => new Date());
  const [paidTime, setPaidTime] = useState(() => localTime(now));
  const [saving, setSaving] = useState(false);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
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
      element: SelectedMembersSummaryField,
      props: {
        label: translateKey(en.common.members),
        members: selectableMembers,
      },
    },
    {
      name: "paymentMethod",
      className: "mt-3",
      element: PaymentMethodSegment,
      props: { label: translateKey(en.edir.contributions.paymentMethod) },
    },
    {
      name: "paidDate",
      className: "mt-3",
      element: ReceivedDateTimeField,
      props: {
        timeValue: paidTime,
        onTimeChange: (time: string) => {
          setPaidTime(time);
          formRef.current?.setValue("paidTime", time);
        },
      },
    },
    {
      name: "externalReference",
      className: "mt-3",
      element: TextInput,
      dependsOn: "paymentMethod",
      showIf: (method) => isTransfer(String(method)),
      props: {
        label: translateKey(en.edir.contributions.transactionId),
        placeholder: translateKey(en.edir.contributions.eGTxn123456),
        mode: textInputMode.OUTLINE,
        maxLength: 200,
      },
    },
    {
      name: "evidenceFileId",
      className: "mt-3",
      element: EvidenceUploadField,
      dependsOn: "paymentMethod",
      showIf: (method) => isTransfer(String(method)),
      props: { tenantId: scope.tenantId, onUploadingChange: setUploading },
    },
  ];

  function confirmSubmit(values: AdvanceValues) {
    if (saving) return;
    const count = values.membershipIds.length;
    openConfirmationModal({
      title: i18n.t(
        translateKey(en.edir.contributions.confirmAdvancePaymentTitle),
      ),
      content: i18n.t(
        translateKey(en.edir.contributions.confirmAdvancePaymentMessage),
        {
          count,
          total: `${(Number(amount) * count).toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`,
          date: formatDate(nextDate),
        },
      ),
      okButtonText: i18n.t(translateKey(en.edir.contributions.recordPayment)),
      cancelButtonText: i18n.t(translateKey(en.common.cancel)),
      onOk: () => void submit(values),
      onCancel: () => {},
    });
    openModal({
      ...defaultModalProps,
      content: <ConfirmationModal />,
      showLoadingSpin: false,
      widthPercent: 90,
      header: { show: false, showCloseIcon: false },
    });
  }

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
      setError(translateKey(en.edir.contributions.reviewAdvancePaymentDetails));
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

  return (
    <FormWrapper<AdvanceValues>
      ref={formRef}
      headerTitle={translateKey(en.edir.contributions.collectInAdvance)}
      backInHeader
      defaultValues={{
        membershipIds: [],
        paymentMethod: "CASH",
        paidDate: localDate(now),
        paidTime,
        externalReference: "",
        evidenceFileId: "",
      }}
      schema={advanceSchema()}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.recordAdvancePayment)}
      loading={saving}
      disabled={saving || uploading}
      onSubmit={confirmSubmit}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <View style={[styles.hero, { backgroundColor: colors.primary }]}>
          <View
            pointerEvents="none"
            style={[styles.heroCircle, { backgroundColor: colors.onPrimary }]}
          />
          <Text
            disableTranslation
            style={[styles.heroEyebrow, { color: colors.onPrimary }]}
          >
            {i18n
              .t(translateKey(en.edir.contributions.nextContribution))
              .toLocaleUpperCase()}
          </Text>
          <View style={styles.heroRow}>
            <View style={styles.heroCell}>
              <Text
                disableTranslation
                style={[styles.heroLabel, { color: colors.onPrimary }]}
              >
                {i18n.t(translateKey(en.edir.contributions.dueDate))}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.heroValue, { color: colors.onPrimary }]}
              >
                {formatDate(nextDate)}
              </Text>
            </View>
            <View style={[styles.heroCell, styles.heroCellEnd]}>
              <Text
                disableTranslation
                style={[styles.heroLabel, { color: colors.onPrimary }]}
              >
                {i18n.t(translateKey(en.edir.contributions.amountPerMember))}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.heroValue, { color: colors.onPrimary }]}
              >
                {`${Number(amount).toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`}
              </Text>
            </View>
          </View>
        </View>
      }
      bottomElement={
        <View style={{ paddingBottom: 12 }}>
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

const styles = StyleSheet.create({
  hero: {
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
    overflow: "hidden",
    marginBottom: 6,
  },
  heroCircle: {
    position: "absolute",
    right: -60,
    top: -40,
    width: 190,
    height: 190,
    borderRadius: 95,
    opacity: 0.1,
  },
  heroEyebrow: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.8,
    opacity: 0.85,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
  },
  heroCell: { flexShrink: 1, gap: 2 },
  heroCellEnd: { alignItems: "flex-end" },
  heroLabel: { fontSize: scale(11), opacity: 0.85 },
  heroValue: { fontSize: scale(18), fontFamily: "PlusJakartaSansBold" },
});
