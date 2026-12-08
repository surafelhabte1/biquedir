import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import Toast from "@/src/utils/toast";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { createObligation, type ContributionScope } from "./contribution-data";
import {
  MemberSelectField,
  type SelectableMember,
} from "./member-select-field";
import {
  formatDate,
  formatEtb,
  type ContributionPeriod,
  type Obligation,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type PenaltyValues = { membershipIds: string[] };

const schema = z.object({
  membershipIds: z
    .array(z.string())
    .min(
      1,
      translateKey(en.edir.contributions.selectAtLeastOneMemberToPenalize),
    ),
});

// Assigns the configured late-contribution penalty to overdue unpaid members
// of one contribution period.
export function PenalizeMembersForm({
  scope,
  period,
  eligible,
  penaltyAmount,
  onDone,
}: {
  scope: ContributionScope;
  period: ContributionPeriod;
  eligible: Obligation[];
  penaltyAmount: string;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const members = useMemo<SelectableMember[]>(
    () =>
      eligible.map((item) => ({
        membershipId: item.membershipId,
        memberNumber: item.memberNumber,
        memberName: item.memberName,
        caption: `${formatEtb(item.outstandingAmount)} unpaid`,
      })),
    [eligible],
  );

  const fields: FieldConfig<PenaltyValues>[] = [
    { name: "membershipIds", element: MemberSelectField, props: { members } },
  ];

  async function save(values: PenaltyValues) {
    setError("");
    const parsed = EdirValidation.OneOffObligationCreate.safeParse({
      membershipIds: values.membershipIds,
      type: "PENALTY",
      // The API recognizes this wording to apply the late-contribution amount.
      reason: `Late payment penalty for contribution due ${formatDate(period.dueDate)}`,
      amount: penaltyAmount,
      currency: "ETB",
      dueDate: period.dueDate,
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.message ?? "Review the penalty details.",
      );
      return;
    }
    setSaving(true);
    try {
      await createObligation(scope, parsed.data);
      const count = values.membershipIds.length;
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.penaltyAssignedToValueMemberValue), {
          value0: count,
          value1: count === 1 ? "" : "s",
        }),
      });
      await onDone();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<PenaltyValues>
      headerTitle={translateKey(en.edir.contributions.penalizeUnpaidMembers)}
      defaultValues={{ membershipIds: [] }}
      schema={schema}
      fields={fields}
      buttonTitle={translateKey(en.edir.contributions.assignPenalty)}
      loading={saving}
      disabled={saving}
      onSubmit={(values) => void save(values)}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <View
          style={{
            borderRadius: 12,
            padding: 12,
            gap: 2,
            backgroundColor: colors.surfaceVariant,
          }}
        >
          <Text
            disableTranslation
            style={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSansSemiBold",
              fontSize: scale(13),
            }}
          >
            {translateKey(en.edir.contributions.lateContributionPenalty)}{" "}
            {formatEtb(penaltyAmount)}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(en.edir.contributions.contributionDue)}{" "}
            {formatDate(period.dueDate)}
            {i18n.t(
              translateKey(
                en.edir.contributions
                  .onlyMembersWhoseContributionIsStillUnpaidAfterTheCollectionTimeAreListed,
              ),
            )}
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
