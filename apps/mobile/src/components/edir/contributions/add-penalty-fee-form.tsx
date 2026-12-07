import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import {
  TextArea,
  TextInput,
  textInputMode,
} from "@/src/components/ui/text-inputs";
import Toast from "@/src/utils/toast";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { DateField } from "../date-field";
import { createObligation, type ContributionScope } from "./contribution-data";
import { FeeTypeField, type FeeTypeOption } from "./fee-type-field";
import {
  MemberSelectField,
  type SelectableMember,
} from "./member-select-field";
import {
  localDate,
  penaltyFeeTypeOptions,
  type ContributionMember,
  type CustomObligationAmount,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

type PenaltyFeeValues = {
  type: string;
  amount: string;
  reason: string;
  dueDate: string;
  membershipIds: string[];
};

const customPrefix = "CUSTOM_OBLIGATION:";

function penaltyFeeSchema(options: FeeTypeOption[]) {
  return z
    .object({
      type: z
        .string()
        .min(1, translateKey(en.edir.contributions.chooseAPenaltyFeeType)),
      amount: z.string().trim(),
      reason: z
        .string()
        .trim()
        .min(
          3,
          translateKey(
            en.edir.contributions
              .describeWhyThisFeeWasRecordedAtLeast3Characters,
          ),
        )
        .max(1000),
      dueDate: z
        .string()
        .min(1, translateKey(en.edir.contributions.chooseADueDate)),
      membershipIds: z
        .array(z.string())
        .min(1, translateKey(en.edir.contributions.selectAtLeastOneMember)),
    })
    .superRefine((values, context) => {
      const option = options.find((item) => item.value === values.type);
      if (values.type === "OTHER") {
        if (
          !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/.test(values.amount) ||
          Number(values.amount) <= 0
        ) {
          context.addIssue({
            code: "custom",
            path: ["amount"],
            message: translateKey(
              en.edir.contributions.enterAnAmountGreaterThanZero,
            ),
          });
        }
      } else if (!option?.amount || Number(option.amount) <= 0) {
        context.addIssue({
          code: "custom",
          path: ["type"],
          message: translateKey(
            en.edir.contributions
              .configureAFixedAmountForThisTypeInAmountSettingsFirst,
          ),
        });
      }
    });
}

export function AddPenaltyFeeForm({
  scope,
  members,
  obligationAmounts,
  customObligationAmounts,
  onDone,
}: {
  scope: ContributionScope;
  members: ContributionMember[];
  obligationAmounts: Record<string, string>;
  customObligationAmounts: CustomObligationAmount[];
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const typeOptions = useMemo<FeeTypeOption[]>(
    () => [
      ...penaltyFeeTypeOptions.map(({ value, label }) => ({
        value,
        label,
        amount:
          value === "OTHER" ? undefined : (obligationAmounts[value] ?? ""),
      })),
      ...customObligationAmounts.map((item) => ({
        value: `${customPrefix}${item.id}`,
        label: item.name,
        amount: item.amount,
      })),
    ],
    [customObligationAmounts, obligationAmounts],
  );
  const selectableMembers = useMemo<SelectableMember[]>(
    () =>
      [...members].sort((left, right) =>
        left.memberNumber.localeCompare(right.memberNumber, undefined, {
          numeric: true,
        }),
      ),
    [members],
  );

  const fields: FieldConfig<PenaltyFeeValues>[] = [
    { name: "type", element: FeeTypeField, props: { options: typeOptions } },
    {
      name: "amount",
      element: TextInput,
      dependsOn: "type",
      showIf: (type) => type === "OTHER",
      props: {
        label: `${translateKey(en.common.amount)}`,
        mode: textInputMode.OUTLINE,
        keyboardType: "decimal-pad",
      },
    },
    {
      name: "reason",
      element: TextArea,
      props: {
        label: translateKey(
          en.edir.contributions.reason2,
          "edir.contributions.reason2",
        ),
        placeholder: translateKey(
          en.edir.contributions.describeWhyThisFeeWasRecorded,
        ),
        mode: textInputMode.OUTLINE,
        numberOfLines: 3,
        maxLength: 1000,
      },
    },
    {
      name: "dueDate",
      element: DateField,
      props: { label: translateKey(en.edir.contributions.dueDate) },
    },
    {
      name: "membershipIds",
      element: MemberSelectField,
      props: { members: selectableMembers },
    },
  ];

  async function save(values: PenaltyFeeValues) {
    setError("");
    const custom = values.type.startsWith(customPrefix)
      ? customObligationAmounts.find(
          (item) => item.id === values.type.slice(customPrefix.length),
        )
      : undefined;
    const option = typeOptions.find((item) => item.value === values.type);
    const parsed = EdirValidation.OneOffObligationCreate.safeParse({
      membershipIds: values.membershipIds,
      type: custom ? "OTHER" : values.type,
      ...(custom
        ? { customAmountId: custom.id, customAmountGroup: "OBLIGATION" }
        : {}),
      reason: values.reason.trim(),
      amount:
        values.type === "OTHER" ? values.amount.trim() : (option?.amount ?? ""),
      currency: "ETB",
      dueDate: values.dueDate,
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ??
          translateKey(en.edir.contributions.reviewThePenaltyFeeDetails),
      );
      return;
    }
    setSaving(true);
    try {
      await createObligation(scope, parsed.data);
      const count = values.membershipIds.length;
      Toast.show({
        type: "success",
        text1: `${translateKey(en.edir.contributions.penaltyFeeRecordedFor)} ${count} ${translateKey(en.edir.contributions.member)}${count === 1 ? "" : "s"}.`,
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<PenaltyFeeValues>
      headerTitle={translateKey(en.edir.contributions.addPenaltyFee)}
      defaultValues={{
        type: "PENALTY",
        amount: "",
        reason: "",
        dueDate: localDate(),
        // All active members start selected, as on the web.
        membershipIds: selectableMembers.map((member) => member.membershipId),
      }}
      schema={penaltyFeeSchema(typeOptions)}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.recordPenaltyFee)}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <Text
          disableTranslation
          className="rounded-xl p-3"
          style={{
            fontSize: scale(12),
            backgroundColor: colors.surfaceVariant,
            color: colors.onSurfaceVariant,
          }}
        >
          {translateKey(
            en.edir
              .allActiveMembersAreSelectedInitiallyUnselectMembersWhoShouldNotReceiveThisFee,
          )}
        </Text>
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
