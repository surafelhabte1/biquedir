import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Checkbox, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export type SelectableMember = {
  membershipId: string;
  memberNumber: string;
  memberName: string;
  caption?: string;
};

const visibleLimit = 50;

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
        label="Search members"
        placeholder="Search by member name or index"
        mode={textInputMode.OUTLINE}
        value={search}
        onChangeText={setSearch}
      />
      <View style={styles.toolbar}>
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {value.length.toLocaleString()} of {members.length.toLocaleString()} selected
        </Text>
        <Button
          mode="text"
          compact
          disabled={matching.length === 0}
          onPress={toggleMatching}
          textColor={colors.primary}
        >
          {allMatchingSelected
            ? "Clear matching"
            : `Select all ${matching.length.toLocaleString()} matching`}
        </Button>
      </View>

      {matching.length === 0 ? (
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          No matching members. Try a different name or index.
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
          Showing the first {visibleLimit} of {matching.length.toLocaleString()}{" "}
          matching members. Search to narrow the list, or use “Select all
          matching”.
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
