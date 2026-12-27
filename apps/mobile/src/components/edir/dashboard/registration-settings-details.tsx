import { Text } from "@/src/components/ui/text";
import { IconTile, type Tone } from "@/src/components/ui/design-kit";
import {
  CalendarCheck,
  FileCog,
  Laptop,
  ListOrdered,
  UserCheck,
  type LucideIcon,
} from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { Workspace } from "../../../../../../packages/contracts/src/edir";
import { formatDate } from "./format";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const tr = (value: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(value), options);

function SettingRow({
  icon,
  tone,
  label,
  value,
  first,
}: {
  icon: LucideIcon;
  tone: Tone;
  label: string;
  value: string;
  first?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.row,
        !first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <IconTile icon={icon} tone={tone} size={38} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text
          disableTranslation
          style={[styles.label, { color: colors.onSurfaceVariant }]}
        >
          {label}
        </Text>
        <Text
          disableTranslation
          style={[styles.value, { color: colors.onSurface }]}
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

/** Read-only view of the registration rule in effect for new members. */
export function RegistrationSettingsDetails({
  workspace,
}: {
  workspace: Workspace;
}) {
  const { colors, dark } = useTheme();
  const rule = workspace.rule;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text
        disableTranslation
        style={[styles.intro, { color: colors.onSurfaceVariant }]}
      >
        {tr(en.more.registration.currentlyInEffect)}
      </Text>

      {rule ? (
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <SettingRow
            first
            icon={UserCheck}
            tone="success"
            label={tr(en.more.registration.initialMembershipStatus)}
            value={tr(en.more.registration.active)}
          />
          <SettingRow
            icon={ListOrdered}
            tone="primary"
            label={tr(en.more.registration.memberNumbering)}
            value={
              rule.payload.membership.memberNumberAssignment ===
              "SYSTEM_SEQUENTIAL"
                ? tr(en.more.registration.systemAssignedSequential)
                : tr(en.more.registration.manual)
            }
          />
          <SettingRow
            icon={FileCog}
            tone="neutral"
            label={tr(en.more.registration.settingsVersion)}
            value={tr(en.more.registration.versionNumber, {
              version: rule.version,
            })}
          />
          <SettingRow
            icon={CalendarCheck}
            tone="neutral"
            label={tr(en.more.registration.effectiveFrom)}
            value={formatDate(rule.effectiveFrom)}
          />
        </View>
      ) : (
        <Text
          disableTranslation
          style={{ color: colors.error, fontSize: scale(12) }}
        >
          {tr(en.more.registration.unavailable)}
        </Text>
      )}

      <View
        style={[
          styles.notice,
          { backgroundColor: dark ? colors.primaryContainer : "#E0F2FE" },
        ]}
      >
        <Laptop size={18} color={colors.primary} />
        <Text
          disableTranslation
          style={[styles.noticeText, { color: colors.primary }]}
        >
          {tr(en.more.registration.changedFromWebPortal)}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 14 },
  intro: { fontSize: scale(12), lineHeight: scale(17) },
  card: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  label: { fontSize: scale(11) },
  value: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  notice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 14,
    padding: 14,
  },
  noticeText: { flex: 1, fontSize: scale(12), lineHeight: scale(17) },
});
