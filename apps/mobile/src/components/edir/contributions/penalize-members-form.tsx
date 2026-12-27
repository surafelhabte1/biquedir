import {
  FormWrapper,
  type FieldConfig,
} from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import Toast from "@/src/utils/toast";
import { Index as ConfirmationModal } from "@/src/components/common/confirmation-modal";
import {
  defaultModalProps,
  useConfirmationModalStore,
  useModalStore,
} from "@/src/store/modal.store";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Gavel, MessageSquareMore } from "lucide-react-native";
import { toneColors } from "@/src/components/ui/design-kit";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { z } from "zod";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import { createObligation, type ContributionScope } from "./contribution-data";
import {
  SelectedMembersSummaryField,
  type SelectableMember,
} from "./member-select-field";
import {
  formatDate,
  formatEtb,
  formatMonthYear,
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
  const theme = useTheme();
  const { colors } = theme;
  const danger = toneColors(theme, "danger");
  const [selectedCount, setSelectedCount] = useState(eligible.length);
  const [saving, setSaving] = useState(false);
  const openConfirmationModal = useConfirmationModalStore(
    (state) => state.openConfirmationModal,
  );
  const openModal = useModalStore((state) => state.openModal);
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
    {
      name: "membershipIds",
      element: SelectedMembersSummaryField,
      props: { label: translateKey(en.common.members), members },
    },
  ];

  function confirmSave(values: PenaltyValues) {
    if (saving) return;
    const count = values.membershipIds.length;
    openConfirmationModal({
      title: i18n.t(translateKey(en.edir.contributions.confirmPenalizeTitle)),
      content: i18n.t(
        translateKey(en.edir.contributions.confirmPenalizeMessage),
        {
          amount: `${Number(penaltyAmount).toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`,
          count,
          total: `${(Number(penaltyAmount) * count).toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`,
        },
      ),
      okButtonText: i18n.t(translateKey(en.edir.contributions.assignPenalty)),
      cancelButtonText: i18n.t(translateKey(en.common.cancel)),
      onOk: () => void save(values),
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
      backInHeader
      defaultValues={{
        membershipIds: eligible.map((item) => item.membershipId),
      }}
      onValuesChange={(values) =>
        setSelectedCount(values.membershipIds?.length ?? 0)
      }
      schema={schema}
      fields={fields}
      buttonTitle={
        selectedCount > 0
          ? i18n.t(translateKey(en.edir.contributions.assignPenaltyCount), {
              count: selectedCount,
            })
          : translateKey(en.edir.contributions.assignPenalty)
      }
      loading={saving}
      disabled={saving}
      onSubmit={confirmSave}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <View style={styles.top}>
          <View style={[styles.hero, { backgroundColor: danger.bg }]}>
            <View
              style={[styles.heroIcon, { backgroundColor: colors.surface }]}
            >
              <Gavel size={22} color={danger.fg} />
            </View>
            <View style={styles.heroCopy}>
              <Text
                disableTranslation
                style={[styles.heroLabel, { color: danger.fg }]}
              >
                {i18n.t(
                  translateKey(en.edir.contributions.lateContributionPenalty),
                )}
              </Text>
              <Text
                disableTranslation
                style={[styles.heroAmount, { color: danger.fg }]}
              >
                {`${Number(penaltyAmount).toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            {[
              {
                key: "due",
                label: en.edir.contributions.contributionDue,
                value: formatDate(period.dueDate),
              },
              {
                key: "period",
                label: en.edir.contributions.period,
                value: formatMonthYear(period.dueDate),
              },
              {
                key: "unpaid",
                label: en.edir.contributions.unpaidMembers,
                value: eligible.length.toLocaleString(),
              },
            ].map((row, index, rows) => (
              <View
                key={row.key}
                style={[
                  styles.row,
                  index < rows.length - 1 && {
                    borderBottomWidth: 1,
                    borderBottomColor: colors.outline,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.rowLabel, { color: colors.onSurfaceVariant }]}
                >
                  {i18n.t(translateKey(row.label))}
                </Text>
                <Text
                  disableTranslation
                  style={[styles.rowValue, { color: colors.onSurface }]}
                >
                  {row.value}
                </Text>
              </View>
            ))}
          </View>
        </View>
      }
      bottomElement={
        <View style={styles.bottom}>
          <View
            style={[styles.note, { backgroundColor: colors.primaryContainer }]}
          >
            <MessageSquareMore size={18} color={colors.primary} />
            <Text
              disableTranslation
              style={[styles.noteText, { color: colors.primary }]}
            >
              {i18n.t(translateKey(en.edir.contributions.penaltyMemberNotice))}
            </Text>
          </View>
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
  top: { gap: 10, marginBottom: 8 },
  hero: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  heroCopy: { flex: 1, gap: 1 },
  heroLabel: { fontSize: scale(11) },
  heroAmount: { fontSize: scale(18), fontFamily: "PlusJakartaSansBold" },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 2,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 10,
    borderStyle: "dashed",
  },
  rowLabel: { fontSize: scale(11.5) },
  rowValue: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  bottom: { gap: 8, paddingTop: 12, paddingBottom: 16 },
  note: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 12,
    padding: 12,
  },
  noteText: { flex: 1, fontSize: scale(11.5), lineHeight: scale(17) },
});
