import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { Pill } from "@/src/components/ui/design-kit";
import { ChevronRight, MapPin } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import type { EdirMeeting } from "../data";
import { meetingStatusLabel, meetingTypeLabel } from "./meeting-labels";
import { DateBadge, meetingStatusTone, shortWeekdayTime } from "./meeting-ui";

export function MeetingCard({
  meeting,
  onPress,
  badge = "muted",
  first = true,
  last = true,
}: {
  meeting: EdirMeeting;
  onPress: () => void;
  badge?: "solid" | "soft" | "muted";
  /** Grouped rows: only the first/last row keeps its top/bottom radius. */
  first?: boolean;
  last?: boolean;
}) {
  const { colors } = useTheme();
  const upcoming = badge !== "muted";
  const present = meeting.attendance.filter(
    (row) => row.status === "PRESENT",
  ).length;
  const detail = [
    meetingTypeLabel(meeting.meetingType),
    upcoming
      ? shortWeekdayTime(meeting.scheduledAt)
      : meeting.status === "HELD" || meeting.status === "CLOSED"
        ? i18n.t(translateKey(en.edir.meeting.presentCount), {
            count: present,
          })
        : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={meeting.title}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
        !first && styles.squareTop,
        !last && styles.squareBottom,
      ]}
    >
      <DateBadge
        value={meeting.scheduledAt ?? meeting.heldAt}
        variant={badge}
      />
      <View style={styles.details}>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.title, { color: colors.onSurface }]}
        >
          {meeting.title}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
        >
          {detail}
        </Text>
        {upcoming && meeting.location ? (
          <View style={styles.location}>
            <MapPin size={13} color={colors.onSurfaceVariant} />
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
            >
              {meeting.location}
            </Text>
          </View>
        ) : null}
      </View>
      <Pill
        label={meetingStatusLabel(meeting.status)}
        tone={meetingStatusTone(meeting.status)}
      />
      <ChevronRight size={18} color={colors.onSurfaceVariant} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  squareTop: {
    marginTop: -1,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  squareBottom: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 16,
    padding: 11,
    gap: 8,
  },
  details: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontFamily: "PlusJakartaSansBold", fontSize: scale(12.5) },
  subtitle: { fontSize: scale(10.5), flexShrink: 1 },
  location: { flexDirection: "row", alignItems: "center", gap: 4 },
});
