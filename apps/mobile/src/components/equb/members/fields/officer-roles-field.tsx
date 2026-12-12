import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  isOfficerRole,
  officerRoleCodes,
  officerRoleLabel,
} from "../../setup/types";
import { StyleSheet, View } from "react-native";
import { Checkbox, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export function OfficerRolesField({
  value = [],
  onChangeText,
  officerRoles,
  disabled = false,
  hideChairperson = false,
  error,
  errorMessage,
}: {
  value?: string[];
  onChangeText?: (roles: string[]) => void;
  officerRoles?: string[];
  disabled?: boolean;
  hideChairperson?: boolean;
  error?: boolean;
  errorMessage?: string;
}) {
  const { colors } = useTheme();
  const availableRoles = new Set(
    (officerRoles?.length ? officerRoles : officerRoleCodes).map((role) =>
      role.toUpperCase(),
    ),
  );
  value.filter(isOfficerRole).forEach((role) => availableRoles.add(role));
  const choices = officerRoleCodes.filter(
    (role) =>
      availableRoles.has(role) &&
      !(hideChairperson && role === "CHAIRPERSON"),
  );
  const selected = new Set(value.map((role) => role.toUpperCase()));

  function toggle(role: string) {
    if (disabled) return;
    const next = new Set(selected);
    if (next.has(role)) next.delete(role);
    else next.add(role);
    onChangeText?.(officerRoleCodes.filter((code) => next.has(code)));
  }

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.onSurfaceVariant }]}>
        {translateKey(en.equb.setup.officerRoles)}
      </Text>
      {choices.map((role) => {
        const checked = selected.has(role);
        return (
          <TouchableOpacity
            key={role}
            accessibilityRole="checkbox"
            accessibilityLabel={officerRoleLabel(role)}
            accessibilityState={{ checked, disabled }}
            disabled={disabled}
            onPress={() => toggle(role)}
            style={styles.option}
          >
            <Checkbox status={checked ? "checked" : "unchecked"} disabled={disabled} />
            <Text>{officerRoleLabel(role)}</Text>
          </TouchableOpacity>
        );
      })}
      {disabled && (
        <Text style={[styles.hint, { color: colors.onSurfaceVariant }]}>
          {translateKey(en.equb.members.yourOwnRoleIsReadOnly)}
        </Text>
      )}
      {error && errorMessage && (
        <Text style={[styles.hint, { color: colors.error }]}>
          {errorMessage}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4, marginTop: 12 },
  label: { fontSize: scale(12), fontFamily: "PlusJakartaSansMedium" },
  option: { flexDirection: "row", alignItems: "center", minHeight: 40 },
  hint: { fontSize: scale(11) },
});
