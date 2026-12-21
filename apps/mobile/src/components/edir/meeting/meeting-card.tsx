import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { CalendarDays, ChevronRight } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { EdirMeeting } from "../data";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { meetingStatusLabel, meetingTypeLabel } from "./meeting-labels";
import { scale } from "react-native-size-matters";

function dateLabel(value: string | null) {
  if (!value) return i18n.t(translateKey(en.common.notSet));
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function MeetingCard({
  meeting,
  onPress,
}: {
  meeting: EdirMeeting;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
      activeOpacity={0.75}
    >
      <View style={[styles.icon, { backgroundColor: colors.surfaceVariant }]}>
        <CalendarDays size={20} color={colors.primary} />
      </View>
      <View style={styles.details}>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {meeting.title}
        </Text>
        <Text
          disableTranslation
          style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
        >
          {meetingTypeLabel(meeting.meetingType)} ·{" "}
          {meetingStatusLabel(meeting.status)}
        </Text>
        <Text
          disableTranslation
          style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
        >
          {dateLabel(meeting.scheduledAt)}
        </Text>
        {meeting.location ? (
          <Text
            disableTranslation
            style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
          >
            {meeting.location}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={20} color={colors.onSurfaceVariant} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    gap: 12,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  details: { flex: 1, gap: 4 },
  title: { fontFamily: "PlusJakartaSansSemiBold", fontSize: scale(14) },
  subtitle: { fontSize: scale(12) },
});
