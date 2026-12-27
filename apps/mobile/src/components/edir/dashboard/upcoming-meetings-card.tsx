import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { router, type Href } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { EdirDashboard } from "./dashboard-data";
import { typeLabel } from "./format";
import { CardHeader, cardStyles } from "./recent-members-card";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

const tr = (key: string) => i18n.t(translateKey(key));

const part = (value: string, options: Intl.DateTimeFormatOptions) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", {
        ...options,
        timeZone: "Africa/Addis_Ababa",
      }).format(date)
    : "";
};

export function UpcomingMeetingsCard({
  meetings,
}: {
  meetings: EdirDashboard["upcomingMeetings"];
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        cardStyles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <CardHeader
        title={tr(en.edir.dashboard.upcomingMeetings)}
        description={tr(en.edir.dashboard.theNextScheduledMeetingsForThisEdir)}
        linkLabel={tr(en.edir.dashboard.viewSchedule)}
        onLink={() => router.push("/edir/meetings" as Href)}
      />
      {meetings.length ? (
        meetings.map((meeting, index) => (
          <Pressable
            key={meeting.meetingId}
            accessibilityRole="button"
            accessibilityLabel={meeting.title}
            onPress={() =>
              router.push({
                pathname: "/edir/meeting/[meetingId]",
                params: { meetingId: meeting.meetingId },
              } as Href)
            }
            style={[
              cardStyles.row,
              index < meetings.length - 1 && {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.outlineVariant,
              },
            ]}
          >
            <View
              style={[
                styles.date,
                { backgroundColor: colors.primaryContainer },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.month, { color: colors.primary }]}
              >
                {part(meeting.scheduledAt, { month: "short" }).toUpperCase()}
              </Text>
              <Text
                disableTranslation
                style={[styles.day, { color: colors.primary }]}
              >
                {part(meeting.scheduledAt, { day: "numeric" })}
              </Text>
            </View>
            <View style={cardStyles.copy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[cardStyles.name, { color: colors.onSurface }]}
              >
                {meeting.title}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[cardStyles.sub, { color: colors.onSurfaceVariant }]}
              >
                {`${typeLabel(meeting.meetingType)} · ${part(meeting.scheduledAt, { hour: "numeric", minute: "2-digit" })}`}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.onSurfaceVariant} />
          </Pressable>
        ))
      ) : (
        <Text
          disableTranslation
          style={[cardStyles.sub, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.edir.dashboard.scheduledMeetingsWillAppearHere)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  date: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  month: { fontSize: scale(8.5), fontFamily: "PlusJakartaSansBold" },
  day: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
    lineHeight: scale(16),
  },
});
