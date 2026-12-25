import { IconTile, type Tone } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import {
  Activity,
  Banknote,
  CalendarDays,
  Gavel,
  HeartHandshake,
  ScrollText,
  SlidersHorizontal,
  Trophy,
  UserMinus,
  UserPlus,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  auditTime,
  auditTitle,
  auditVisualKind,
  readableTarget,
  type AuditVisualKind,
} from "./audit-format";
import type { AuditLogEntry } from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";

const VISUALS: Record<AuditVisualKind, { icon: LucideIcon; tone: Tone }> = {
  payment: { icon: Banknote, tone: "success" },
  penalty: { icon: Gavel, tone: "danger" },
  member: { icon: UserPlus, tone: "neutral" },
  memberRemoved: { icon: UserMinus, tone: "danger" },
  setting: { icon: SlidersHorizontal, tone: "primary" },
  bylaw: { icon: ScrollText, tone: "warning" },
  meeting: { icon: CalendarDays, tone: "primary" },
  event: { icon: HeartHandshake, tone: "warning" },
  draw: { icon: Trophy, tone: "warning" },
  other: { icon: Activity, tone: "neutral" },
};

export function auditVisual(action: string) {
  return VISUALS[auditVisualKind(action)];
}

/** One row inside a day group: icon, title, "who · role · what", time. */
export function AuditEventCard({
  event,
  first,
  onPress,
}: {
  event: AuditLogEntry;
  first?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const title = auditTitle(event.action);
  const visual = auditVisual(event.action);
  const meta = [
    event.performedByName,
    event.performedByRole,
    readableTarget(event),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${i18n.t(translateKey(en.audit.showDetailsFor))} ${title}`}
      onPress={onPress}
      style={[
        styles.row,
        !first && {
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: colors.outline,
        },
      ]}
    >
      <IconTile icon={visual.icon} tone={visual.tone} size={36} />
      <View style={styles.copy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.title, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.meta, { color: colors.onSurfaceVariant }]}
        >
          {meta}
        </Text>
      </View>
      <Text
        disableTranslation
        style={[styles.time, { color: colors.onSurfaceVariant }]}
      >
        {auditTime(event.occurredAt)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  meta: { fontSize: scale(11), lineHeight: scale(16) },
  time: { fontSize: scale(11), fontFamily: "PlusJakartaSansMedium" },
});
