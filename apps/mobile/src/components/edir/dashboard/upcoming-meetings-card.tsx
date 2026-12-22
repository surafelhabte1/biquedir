import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { router, type Href } from "expo-router";
import { CalendarDays } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { DashboardCard, DashboardEmpty } from "./dashboard-card";
import type { EdirDashboard } from "./dashboard-data";
import { meetingDate, typeLabel } from "./format";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export function UpcomingMeetingsCard({
  meetings,
}: {
  meetings: EdirDashboard["upcomingMeetings"];
}) {
  const { colors } = useTheme();
  return (
    <DashboardCard
      title={translateKey(en.edir.dashboard.upcomingMeetings)}
      compact
      description={translateKey(
        en.edir.dashboard.theNextScheduledMeetingsForThisEdir,
      )}
      linkLabel={translateKey(en.edir.dashboard.viewSchedule)}
      onLinkPress={() => router.push("/edir/meetings" as Href)}
    >
      {meetings.length ? (
        meetings.map((meeting) => (
          <TouchableOpacity
            key={meeting.meetingId}
            accessibilityRole="button"
            accessibilityLabel={i18n.t(translateKey(en.edir.valueValue), {
              value0: meeting.title,
              value1: meetingDate(meeting.scheduledAt),
            })}
            onPress={() =>
              router.push({
                pathname: "/edir/meeting/[meetingId]",
                params: { meetingId: meeting.meetingId },
              } as Href)
            }
            style={[styles.row, { borderColor: colors.outlineVariant }]}
          >
            <View
              style={[
                styles.icon,
                { backgroundColor: colors.secondaryContainer },
              ]}
            >
              <CalendarDays size={14} color={colors.primary} />
            </View>
            <View style={styles.copy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.title, { color: colors.onSurface }]}
              >
                {meeting.title}
              </Text>
              <Text
                disableTranslation
                style={[styles.detail, { color: colors.onSurfaceVariant }]}
              >
                {typeLabel(meeting.meetingType)} ·{" "}
                {meetingDate(meeting.scheduledAt)}
              </Text>
            </View>
          </TouchableOpacity>
        ))
      ) : (
        <DashboardEmpty
          title={translateKey(en.edir.dashboard.noUpcomingMeetings)}
          message={translateKey(
            en.edir.dashboard.scheduledMeetingsWillAppearHere,
          )}
        />
      )}
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, gap: 1 },
  title: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  detail: { fontSize: scale(10) },
});
