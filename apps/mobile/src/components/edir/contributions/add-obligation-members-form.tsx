import { IconTile } from "@/src/components/ui/design-kit";
import { FormWrapper } from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ChevronRight, CircleMinus, UserPlus } from "lucide-react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { z } from "zod";
import * as EdirValidation from "../../../../../../packages/validation/src/edir/index";
import {
  addObligationMembers,
  useInvalidateContributions,
  type ContributionScope,
} from "./contribution-data";
import type { SelectableMember } from "./member-select-field";
import { usePenaltyFeeDraftStore } from "./penalty-fee-draft.store";
import { categoryVisual } from "./penalty-category-card";
import {
  formatDate,
  obligationTypeName,
  type CustomObligationAmount,
  type PenaltyFeeCategory,
} from "./types";

type AddMembersValues = Record<string, never>;
const schema = z.object({});
const emptyMembershipIds: string[] = [];

export function AddObligationMembersForm({
  scope,
  category,
  activeMembers,
  customObligationAmounts = [],
  bottomSheetMode = false,
  onSelectMembers,
  onDone,
}: {
  scope: ContributionScope;
  category: PenaltyFeeCategory;
  activeMembers: SelectableMember[];
  customObligationAmounts?: CustomObligationAmount[];
  bottomSheetMode?: boolean;
  onSelectMembers: () => void;
  onDone: () => Promise<void>;
}) {
  const { colors } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const invalidate = useInvalidateContributions(scope);
  const draft = usePenaltyFeeDraftStore((state) =>
    state.existingFeeDraft?.batchId === category.batchId
      ? state.existingFeeDraft
      : null,
  );
  const setDraft = usePenaltyFeeDraftStore(
    (state) => state.setExistingFeeDraft,
  );
  const clearDraft = usePenaltyFeeDraftStore(
    (state) => state.clearExistingFeeDraft,
  );
  const selectedMembershipIds = draft?.membershipIds ?? emptyMembershipIds;
  const members = useMemo(
    () =>
      activeMembers.filter(
        (member) =>
          !category.members.some(
            (assigned) => assigned.membershipId === member.membershipId,
          ),
      ),
    [activeMembers, category.members],
  );

  const selectedMembers = members.filter((member) =>
    selectedMembershipIds.includes(member.membershipId),
  );
  const visual = categoryVisual(category);

  function removeMember(membershipId: string) {
    if (!category.batchId) return;
    setDraft({
      batchId: category.batchId,
      membershipIds: selectedMembershipIds.filter((id) => id !== membershipId),
    });
  }

  useEffect(() => {
    if (!category.batchId) return;
    const currentDraft = usePenaltyFeeDraftStore.getState().existingFeeDraft;
    if (currentDraft?.batchId !== category.batchId) {
      setDraft({ batchId: category.batchId, membershipIds: [] });
    }
  }, [category.batchId, setDraft]);

  async function save() {
    setError("");
    if (selectedMembershipIds.length === 0) {
      setError(translateKey(en.edir.contributions.selectAtLeastOneMember));
      return;
    }
    const parsed = EdirValidation.OneOffObligationMembersAdd.safeParse({
      batchId: category.batchId,
      membershipIds: selectedMembershipIds,
    });
    if (!parsed.success || !category.batchId) {
      setError(translateKey(en.edir.contributions.reviewMembersToAdd));
      return;
    }

    setSaving(true);
    try {
      const result = await addObligationMembers(scope, category.batchId, {
        membershipIds: parsed.data.membershipIds,
      });
      Toast.show({
        type: "success",
        text1: i18n.t(translateKey(en.edir.contributions.membersAddedToFee), {
          count: result?.createdCount ?? selectedMembershipIds.length,
        }),
      });
      await invalidate();
      await onDone();
      clearDraft();
    } catch (error) {
      const message = getErrorMessage(
        error,
        translateKey(en.edir.contributions.couldNotAddMembersToFee),
      );
      setError(message);
      Toast.show({ type: "error", text1: message });
    } finally {
      setSaving(false);
    }
  }

  return (
    <FormWrapper<AddMembersValues>
      headerTitle={translateKey(en.edir.contributions.addMembersToFee)}
      headerShown={!bottomSheetMode}
      backInHeader={!bottomSheetMode}
      submitButtonPosition={bottomSheetMode ? "footer" : "header"}
      defaultValues={{}}
      schema={schema}
      fields={[]}
      buttonTitle={translateKey(en.edir.contributions.addMembers)}
      loading={saving}
      disabled={saving || members.length === 0}
      onSubmit={() => void save()}
      onSuccess={() => {}}
      onError={() => {}}
      topElement={
        <View style={styles.top}>
          <View
            style={[
              styles.feeCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
              },
            ]}
          >
            <IconTile icon={visual.icon} tone={visual.tone} size={38} />
            <View style={styles.copy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.title, { color: colors.onSurface }]}
              >
                {obligationTypeName(
                  category.type,
                  category.reason,
                  customObligationAmounts,
                )}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.caption, { color: colors.onSurfaceVariant }]}
              >
                {i18n.t(translateKey(en.edir.contributions.eachDue), {
                  amount: Number(category.amount).toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  }),
                  date: formatDate(category.dueDate),
                })}
              </Text>
            </View>
          </View>

          <Text
            disableTranslation
            style={[styles.label, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.edir.contributions.membersToAdd))}
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={members.length === 0}
            onPress={() => {
              setError("");
              onSelectMembers();
            }}
            style={[
              styles.summary,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
                opacity: members.length === 0 ? 0.6 : 1,
              },
            ]}
          >
            <View
              style={[
                styles.summaryIcon,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <UserPlus size={20} color={colors.primary} />
            </View>
            <View style={styles.copy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.summaryTitle, { color: colors.onSurface }]}
              >
                {selectedMembershipIds.length
                  ? i18n.t(
                      translateKey(
                        selectedMembershipIds.length === 1
                          ? en.edir.contributions.oneMemberSelected
                          : en.edir.contributions.multipleMembersSelected,
                      ),
                      { count: selectedMembershipIds.length },
                    )
                  : i18n.t(translateKey(en.edir.contributions.selectMembers))}
              </Text>
              {selectedMembershipIds.length ? (
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[styles.caption, { color: colors.onSurfaceVariant }]}
                >
                  {i18n.t(
                    translateKey(
                      en.edir.contributions.reviewAndEditSelectedMembers,
                    ),
                  )}
                </Text>
              ) : null}
            </View>
            <ChevronRight size={18} color={colors.onSurfaceVariant} />
          </Pressable>

          {selectedMembers.length ? (
            <View
              style={[
                styles.list,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.outlineVariant,
                },
              ]}
            >
              {selectedMembers.map((member, index) => (
                <View
                  key={member.membershipId}
                  style={[
                    styles.row,
                    index < selectedMembers.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.outlineVariant,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.avatar,
                      { backgroundColor: colors.primaryContainer },
                    ]}
                  >
                    <Text
                      disableTranslation
                      style={[styles.avatarText, { color: colors.primary }]}
                    >
                      {initialsOf(member.memberName)}
                    </Text>
                  </View>
                  <View style={styles.copy}>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[styles.name, { color: colors.onSurface }]}
                    >
                      {member.memberName}
                    </Text>
                    <Text
                      disableTranslation
                      style={[
                        styles.caption,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {`#${member.memberNumber}`}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={member.memberName}
                    hitSlop={8}
                    onPress={() => removeMember(member.membershipId)}
                  >
                    <CircleMinus size={20} color={colors.error} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          <Text
            disableTranslation
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {members.length
              ? i18n.t(translateKey(en.edir.contributions.assignedNotListed))
              : i18n.t(
                  translateKey(en.edir.contributions.noMembersAvailableToAdd),
                )}
          </Text>
          {error ? (
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          ) : null}
        </View>
      }
      bottomElement={<View style={{ height: 8 }} />}
    />
  );
}

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

const styles = StyleSheet.create({
  top: { gap: 10, paddingTop: 4 },
  feeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
  caption: { fontSize: scale(11) },
  label: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansMedium",
    marginTop: 2,
  },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  summaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  list: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  name: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
});
