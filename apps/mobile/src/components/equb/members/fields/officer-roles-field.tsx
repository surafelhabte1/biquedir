import { ChipSelectField } from "@/src/components/ui/chip-select-field";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  isOfficerRole,
  officerRoleCodes,
  officerRoleLabel,
} from "../../setup/types";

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
  const availableRoles = new Set(
    (officerRoles?.length ? officerRoles : officerRoleCodes).map((role) =>
      role.toUpperCase(),
    ),
  );
  value.filter(isOfficerRole).forEach((role) => availableRoles.add(role));
  const choices = officerRoleCodes.filter(
    (role) =>
      availableRoles.has(role) && !(hideChairperson && role === "CHAIRPERSON"),
  );
  const selected = new Set(value.map((role) => role.toUpperCase()));

  // "Member" stands for holding no officer role.
  const options = [
    { value: "", label: translateKey(en.equb.members.member) },
    ...choices.map((role) => ({ value: role, label: officerRoleLabel(role) })),
  ];
  const current = choices.find((role) => selected.has(role)) ?? "";

  return (
    <ChipSelectField
      label={translateKey(en.equb.setup.officerRoles)}
      options={options}
      value={current}
      disabled={disabled}
      onChangeText={(role) => {
        if (!disabled) onChangeText?.(role ? [role] : []);
      }}
      hint={
        disabled
          ? translateKey(en.equb.members.yourOwnRoleIsReadOnly)
          : undefined
      }
      errorMessage={error ? errorMessage : undefined}
    />
  );
}
