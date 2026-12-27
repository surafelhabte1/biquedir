import { Text } from "@/src/components/ui/text";
import AppButton, { buttonMode } from "@/src/components/ui/button";
import i18n from "@/i18n";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { Button, Checkbox, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { openMemberSelectionSheet } from "./penalty-member-selection-screen";

export type SelectableMember = {
  membershipId: string;
  memberNumber: string;
  memberName: string;
  caption?: string;
};

const visibleLimit = 50;

export function BottomSheetMemberSelectField({
  members,
  value = [],
  onChangeText,
  errorMessage,
}: {
  members: SelectableMember[];
  value?: string[];
  onChangeText?: (value: string[]) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const closeSelectionSheet = () =>
    useBottomSheetStore.getState().closeBottomSheet();
  const selectedCountKey =
    value.length === 1
      ? en.edir.contributions.oneMemberSelected
      : en.edir.contributions.multipleMembersSelected;

  function openSelectionSheet() {
    openMemberSelectionSheet({
      members,
      selectedMembershipIds: value,
      onConfirm: (membershipIds) => {
        onChangeText?.(membershipIds);
        closeSelectionSheet();
      },
      onCancel: closeSelectionSheet,
    });
  }

  return (
    <View style={styles.bottomSheetField}>
      <Text
        disableTranslation
        style={[styles.caption, { color: colors.onSurfaceVariant }]}
      >
        {i18n.t(translateKey(selectedCountKey), { count: value.length })}
      </Text>
      <AppButton
        title={translateKey(
          value.length > 0
            ? en.edir.contributions.reviewAndEditSelectedMembers
            : en.edir.contributions.selectMembers,
        )}
        onPress={openSelectionSheet}
        mode={buttonMode.OUTLINE}
        textColor={colors.primary}
        labelStyle={{ fontSize: scale(12) }}
        style={{ marginBottom: 0 }}
      />
      {errorMessage ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

function initialsOf(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/**
 * FormWrapper field element: one summary row (avatar stack, selected count)
 * that opens the member selection sheet to review and edit the selection.
 */
export function SelectedMembersSummaryField({
  label,
  members,
  value = [],
  onChangeText,
  errorMessage,
}: {
  label: string;
  members: SelectableMember[];
  value?: string[];
  onChangeText?: (value: string[]) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const selected = members.filter((member) =>
    value.includes(member.membershipId),
  );
  const shown = selected.slice(0, 2);
  const extra = selected.length - shown.length;
  const closeSelectionSheet = () =>
    useBottomSheetStore.getState().closeBottomSheet();

  function openSelectionSheet() {
    openMemberSelectionSheet({
      members,
      selectedMembershipIds: value,
      onConfirm: (membershipIds) => {
        onChangeText?.(membershipIds);
        closeSelectionSheet();
      },
      onCancel: closeSelectionSheet,
    });
  }

  return (
    <View style={styles.summaryField}>
      <Text
        disableTranslation
        style={[styles.summaryLabel, { color: colors.onSurface }]}
      >
        {i18n.t(translateKey(label))}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={openSelectionSheet}
        style={[
          styles.summaryRow,
          {
            backgroundColor: colors.surface,
            borderColor: errorMessage ? colors.error : colors.outlineVariant,
          },
        ]}
      >
        {selected.length ? (
          <View style={styles.avatarStack}>
            {shown.map((member, index) => (
              <View
                key={member.membershipId}
                style={[
                  styles.stackAvatar,
                  {
                    backgroundColor: colors.primaryContainer,
                    borderColor: colors.surface,
                    marginLeft: index === 0 ? 0 : -10,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.stackText, { color: colors.primary }]}
                >
                  {initialsOf(member.memberName)}
                </Text>
              </View>
            ))}
            {extra > 0 ? (
              <View
                style={[
                  styles.stackAvatar,
                  {
                    backgroundColor: colors.primary,
                    borderColor: colors.surface,
                    marginLeft: -10,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.stackText, { color: colors.onPrimary }]}
                >
                  {`+${extra}`}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <View style={styles.summaryCopy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.summaryTitle, { color: colors.onSurface }]}
          >
            {selected.length
              ? i18n.t(
                  translateKey(
                    selected.length === 1
                      ? en.edir.contributions.oneMemberSelected
                      : en.edir.contributions.multipleMembersSelected,
                  ),
                  { count: selected.length },
                )
              : i18n.t(translateKey(en.edir.contributions.selectMembers))}
          </Text>
          {selected.length ? (
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.summarySub, { color: colors.onSurfaceVariant }]}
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
      {errorMessage ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

// FormWrapper field element: searchable multi-select of members, valued as
// the selected membership ids.
export function MemberSelectField({
  members,
  value = [],
  onChangeText,
  errorMessage,
}: {
  members: SelectableMember[];
  value?: string[];
  onChangeText?: (value: string[]) => void;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
  const selected = useMemo(() => new Set(value), [value]);
  const matching = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return members.filter(
      (member) =>
        !term ||
        `${member.memberName} ${member.memberNumber}`
          .toLocaleLowerCase()
          .includes(term),
    );
  }, [members, search]);
  const allMatchingSelected =
    matching.length > 0 &&
    matching.every((member) => selected.has(member.membershipId));

  const toggle = (id: string) =>
    onChangeText?.(
      selected.has(id) ? value.filter((item) => item !== id) : [...value, id],
    );

  const toggleMatching = () => {
    const ids = matching.map((member) => member.membershipId);
    onChangeText?.(
      allMatchingSelected
        ? value.filter((id) => !ids.includes(id))
        : [...new Set([...value, ...ids])],
    );
  };

  return (
    <View style={styles.section}>
      <TextInput
        label={translateKey(en.members.searchMembers)}
        placeholder={translateKey(
          en.edir.contributions.searchByMemberNameOrIndex,
        )}
        mode={textInputMode.OUTLINE}
        value={search}
        onChangeText={setSearch}
      />
      <View style={styles.toolbar}>
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {value.length.toLocaleString()}{" "}
          {translateKey(en.edir.contributions.of)}{" "}
          {members.length.toLocaleString()}{" "}
          {translateKey(en.edir.contributions.selected)}
        </Text>
        <Button
          mode="text"
          compact
          disabled={matching.length === 0}
          onPress={toggleMatching}
          textColor={colors.primary}
        >
          {allMatchingSelected
            ? i18n.t(translateKey(en.edir.contributions.clearMatching))
            : i18n.t(
                translateKey(en.edir.contributions.selectAllMatchingMembers),
                { count: matching.length.toLocaleString() },
              )}
        </Button>
      </View>

      {matching.length === 0 ? (
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(
            en.edir.contributions.noMatchingMembersTryADifferentNameOrIndex,
          )}
        </Text>
      ) : (
        matching.slice(0, visibleLimit).map((member) => {
          const checked = selected.has(member.membershipId);
          return (
            <View
              key={member.membershipId}
              style={[
                styles.row,
                {
                  borderColor: checked ? colors.primary : colors.outlineVariant,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <Checkbox
                status={checked ? "checked" : "unchecked"}
                onPress={() => toggle(member.membershipId)}
              />
              <View style={styles.copy}>
                <Text
                  disableTranslation
                  onPress={() => toggle(member.membershipId)}
                  style={[styles.name, { color: colors.onSurface }]}
                >
                  {member.memberName}
                </Text>
                <Text
                  disableTranslation
                  style={[styles.caption, { color: colors.onSurfaceVariant }]}
                >
                  #{member.memberNumber}
                  {member.caption ? ` · ${member.caption}` : ""}
                </Text>
              </View>
            </View>
          );
        })
      )}
      {matching.length > visibleLimit ? (
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(en.edir.contributions.showingTheFirst)} {visibleLimit}{" "}
          {translateKey(en.edir.contributions.of)}{" "}
          {matching.length.toLocaleString()}{" "}
          {i18n.t(
            translateKey(
              en.edir.contributions
                .matchingMembersSearchToNarrowTheListOrUseSelectAllMatching,
            ),
          )}
        </Text>
      ) : null}
      {errorMessage ? (
        <Text disableTranslation style={{ color: colors.error }}>
          {errorMessage}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  summaryField: { gap: 6, marginTop: 4 },
  summaryLabel: { fontSize: scale(12), fontFamily: "PlusJakartaSansMedium" },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  avatarStack: { flexDirection: "row", alignItems: "center" },
  stackAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  stackText: { fontSize: scale(10), fontFamily: "PlusJakartaSansBold" },
  summaryCopy: { flex: 1, minWidth: 0, gap: 1 },
  summaryTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  summarySub: { fontSize: scale(11) },
  bottomSheetField: {
    gap: 8,
  },
  section: {
    gap: 8,
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 4,
    paddingRight: 10,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  caption: {
    fontSize: scale(11),
  },
});
