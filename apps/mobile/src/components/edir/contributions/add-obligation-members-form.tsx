import Button, { buttonMode } from "@/src/components/ui/button";
import { FormWrapper } from "@/src/components/forms/form-wrapper";
import { Text } from "@/src/components/ui/text";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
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
import {
  formatDate,
  formatEtb,
  obligationTypeName,
  type PenaltyFeeCategory,
} from "./types";

type AddMembersValues = Record<string, never>;
const schema = z.object({});
const emptyMembershipIds: string[] = [];

export function AddObligationMembersForm({
  scope,
  category,
  activeMembers,
  bottomSheetMode = false,
  onSelectMembers,
  onDone,
}: {
  scope: ContributionScope;
  category: PenaltyFeeCategory;
  activeMembers: SelectableMember[];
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
      submitButtonPosition={bottomSheetMode ? "footer" : "header"}
      defaultValues={{}}
      schema={schema}
      fields={[]}
      buttonTitle={translateKey(en.edir.contributions.addMembersToFee)}
      loading={saving}
      disabled={saving || members.length === 0}
      onSubmit={() => void save()}
      onSuccess={() => {}}
      onError={() => {}}
      bottomElement={
        <View style={{ gap: 8, paddingBottom: 8 }}>
          <Text
            disableTranslation
            style={{
              color: colors.onSurfaceVariant,
              fontSize: scale(12),
              textAlign: "center",
            }}
          >
            {i18n.t(
              translateKey(
                selectedMembershipIds.length === 1
                  ? en.edir.contributions.oneMemberSelected
                  : en.edir.contributions.multipleMembersSelected,
              ),
              { count: selectedMembershipIds.length },
            )}
          </Text>
          {selectedMembershipIds.length === 0 ? (
            <Button
              title={translateKey(en.edir.contributions.addMembers)}
              onPress={() => {
                setError("");
                onSelectMembers();
              }}
              mode={buttonMode.OUTLINE}
              style={{ marginBottom: 0 }}
              textColor={colors.primary}
              disabled={members.length === 0}
            />
          ) : (
            <Button
              title={translateKey(
                en.edir.contributions.reviewAndEditSelectedMembers,
              )}
              onPress={() => {
                setError("");
                onSelectMembers();
              }}
              mode={buttonMode.TEXT}
              style={{ marginBottom: 0 }}
              textColor={colors.primary}
            />
          )}
          {error ? (
            <Text disableTranslation style={{ color: colors.error }}>
              {error}
            </Text>
          ) : null}
          {!members.length ? (
            <Text
              disableTranslation
              style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
            >
              {translateKey(en.edir.contributions.noMembersAvailableToAdd)}
            </Text>
          ) : null}
        </View>
      }
    />
  );
}
