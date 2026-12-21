import {
  Index as ContextMenu,
  type MenuItemtype,
} from "@/src/components/common/menu";
import { Text } from "@/src/components/ui/text";
import { MemberAvatar } from "@/src/components/common/member-avatar";
import { MoreHorizontal } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import type { MeetingMember } from "../data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { scale } from "react-native-size-matters";

const attendanceOptions = [
  { value: "", label: translateKey(en.common.notRecorded) },
  {
    value: "PRESENT",
    label: translateKey(en.edir.meeting.present, "edir.meeting.present"),
  },
  {
    value: "ABSENT",
    label: translateKey(en.edir.meeting.absent, "edir.meeting.absent"),
  },
  {
    value: "EXCUSED",
    label: translateKey(en.edir.meeting.excused, "edir.meeting.excused"),
  },
];

export function MeetingAttendanceRow({
  member,
  tenantId,
  value,
  onChange,
  disabled = false,
}: {
  member: MeetingMember;
  tenantId: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const selectedStatus =
    attendanceOptions.find((option) => option.value === value)?.label ??
    attendanceOptions[0].label;
  const menuItems: MenuItemtype[] = attendanceOptions.map((option) => ({
    title: option.label,
    value: option.value,
    onPress: () => onChange(option.value),
  }));
  const statusColor =
    value === "PRESENT"
      ? colors.primary
      : value === "ABSENT"
        ? colors.error
        : value === "EXCUSED"
          ? colors.tertiary
          : colors.onSurfaceVariant;

  return (
    <ContextMenu
      items={menuItems}
      headerTitle={translateKey(
        en.edir.meeting.attendance,
        "edir.meeting.attendance",
      )}
      showCloseIcon
      trigger="press"
      disabled={disabled}
      style={styles.menuTrigger}
      icon={
        <View
          style={[
            styles.row,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <MemberAvatar
            name={member.name}
            tenantId={tenantId}
            avatarUri={member.avatarUri}
            size={40}
          />
          <View style={styles.member}>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.memberName, { color: colors.onSurface }]}
            >
              {member.name}
            </Text>
            <Text
              disableTranslation
              style={[styles.memberNumber, { color: colors.onSurfaceVariant }]}
            >
              {translateKey(en.edir.memberstsx.member)}
              {member.memberNumber}
            </Text>
          </View>
          <View
            style={[styles.status, { backgroundColor: colors.surfaceVariant }]}
          >
            <View
              style={[styles.statusDot, { backgroundColor: statusColor }]}
            />
            <Text
              disableTranslation
              style={[styles.statusText, { color: colors.onSurface }]}
            >
              {selectedStatus}
            </Text>
          </View>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  menuTrigger: { width: "100%" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 72,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    gap: 12,
  },
  member: { flex: 1, gap: 3 },
  memberName: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  memberNumber: { fontSize: scale(12) },
  status: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 6,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: scale(12), fontWeight: "600" },
  menuHint: { marginLeft: -4 },
});
