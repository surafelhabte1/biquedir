import FlatList from "@/src/components/common/flat-list";
import { Text } from "@/src/components/ui/text";
import {
  CalendarDays,
  ClipboardList,
  Clock3,
  MapPin,
} from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Button, Card, useTheme } from "react-native-paper";
import type { EdirMeeting, MeetingData, MeetingMember } from "../data";
import { MeetingAttendanceRow } from "./meeting-attendance-row";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

function dateLabel(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function MeetingDetail({
  meeting,
  data,
  tenantId,
  canManage,
  saving,
  onSaveAttendance,
}: {
  meeting: EdirMeeting;
  data: MeetingData;
  tenantId: string;
  canManage: boolean;
  saving: boolean;
  onSaveAttendance: (
    attendance: { membershipId: string; status: string }[],
  ) => void;
}) {
  const { colors } = useTheme();
  const [attendance, setAttendance] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      meeting.attendance.map((row) => [row.membershipId, row.status]),
    ),
  );
  const existingAttendance = new Map(
    meeting.attendance.map((row) => [row.membershipId, row.status]),
  );

  const canEditAttendance = canManage && meeting.status !== "CLOSED";
  const saveButton = canEditAttendance ? (
    <Button
      mode="contained"
      onPress={() =>
        onSaveAttendance(
          data.members
            .map((member) => ({
              membershipId: member.membershipId,
              status: attendance[member.membershipId] ?? "",
            }))
            .filter((entry) => entry.status),
        )
      }
      loading={saving}
      disabled={
        saving ||
        !data.members.some(
          (member) =>
            attendance[member.membershipId] ??
            existingAttendance.get(member.membershipId),
        )
      }
      style={styles.saveButton}
    >
      {i18n.t(translateKey(en.edir.meeting.saveAttendance))}</Button>
  ) : undefined;

  const header = (
    <View style={styles.header}>
      <Card
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Card.Content style={styles.cardContent}>
          <View style={styles.titleRow}>
            <View
              style={[
                styles.meetingIcon,
                { backgroundColor: colors.secondaryContainer },
              ]}
            >
              <CalendarDays size={22} color={colors.primary} />
            </View>
            <View style={styles.titleContent}>
              <Text
                disableTranslation
                numberOfLines={2}
                style={[styles.title, { color: colors.onSurface }]}
              >
                {meeting.title}
              </Text>
              <Text
                disableTranslation
                style={[styles.type, { color: colors.onSurfaceVariant }]}
              >
                {meeting.meetingType.replaceAll("_", " ")}
              </Text>
            </View>
            <View
              style={[
                styles.meetingStatus,
                { backgroundColor: colors.surfaceVariant },
              ]}
            >
              <Text
                disableTranslation
                style={[styles.statusText, { color: colors.onSurfaceVariant }]}
              >
                {meeting.status.replaceAll("_", " ")}
              </Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.outline }]} />

          <View style={styles.meetingInfo}>
            <View style={styles.infoRow}>
              <Clock3 size={17} color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.edir.meeting.scheduled, "edir.meeting.scheduled")}
              </Text>
              <Text
                disableTranslation
                style={[styles.infoValue, { color: colors.onSurface }]}
              >
                {dateLabel(meeting.scheduledAt)}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <CalendarDays size={17} color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.edir.meeting.held, "edir.meeting.held")}
              </Text>
              <Text
                disableTranslation
                style={[styles.infoValue, { color: colors.onSurface }]}
              >
                {dateLabel(meeting.heldAt)}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <MapPin size={17} color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.infoLabel, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.common.location)}
              </Text>
              <Text
                disableTranslation
                numberOfLines={2}
                style={[styles.infoValue, { color: colors.onSurface }]}
              >
                {meeting.location || translateKey(en.common.notSet)}
              </Text>
            </View>
          </View>

          {meeting.agenda ? (
            <View
              style={[
                styles.agenda,
                { backgroundColor: colors.surfaceVariant },
              ]}
            >
              <View style={styles.agendaTitle}>
                <ClipboardList size={17} color={colors.primary} />
                <Text
                  disableTranslation
                  style={[styles.agendaLabel, { color: colors.onSurface }]}
                >
                  {translateKey(en.common.agenda)}
                </Text>
              </View>
              <Text
                disableTranslation
                style={[styles.agendaText, { color: colors.onSurfaceVariant }]}
              >
                {meeting.agenda}
              </Text>
            </View>
          ) : null}
        </Card.Content>
      </Card>
      {canEditAttendance ? (
        <View style={styles.attendanceHeader}>
          <View style={styles.attendanceTitleRow}>
            <View style={styles.attendanceTitle}>
              <Text
                disableTranslation
                variant="titleMedium"
                style={{ color: colors.onSurface }}
              >
                {translateKey(en.edir.meeting.recordAttendance)}
              </Text>
              <Text
                disableTranslation
                style={[
                  styles.attendanceHint,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {translateKey(en.edir.meeting.pressAndHoldAMemberToSetTheirStatus)}
              </Text>
            </View>
            <Text
              disableTranslation
              style={[styles.memberCount, { color: colors.onSurfaceVariant }]}
            >
              {data.members.length}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
  const attendanceList = (
    <FlatList<MeetingMember>
      data={data.members}
      alternateRowStyle={false}
      keyExtractor={(member) => member.membershipId}
      emptyDataTitle={translateKey(en.edir.meeting.noActiveMembersAreAvailable)}
      contentContainerStyle={styles.listContent}
      header={header}
      renderItem={({ item }) => (
        <MeetingAttendanceRow
          member={item}
          tenantId={tenantId}
          disabled={!canEditAttendance}
          value={
            attendance[item.membershipId] ??
            existingAttendance.get(item.membershipId) ??
            ""
          }
          onChange={(value) =>
            setAttendance((current) => ({
              ...current,
              [item.membershipId]: value,
            }))
          }
        />
      )}
      ListFooter={saveButton}
    />
  );

  if (canManage) return <View style={styles.screen}>{attendanceList}</View>;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.listContent}
    >
      {header}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingBottom: 24 },
  header: { paddingTop: 16 },
  card: { marginBottom: 20, borderWidth: 1, borderRadius: 16 },
  cardContent: { gap: 16, paddingTop: 16 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  meetingIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  titleContent: { flex: 1, gap: 3 },
  title: { fontSize: 17, fontFamily: "PlusJakartaSansSemiBold" },
  type: { fontSize: 12, textTransform: "capitalize" },
  meetingStatus: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusText: { fontSize: 11, fontWeight: "600", textTransform: "capitalize" },
  divider: { height: StyleSheet.hairlineWidth },
  meetingInfo: { gap: 14 },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  infoLabel: { width: 74, fontSize: 12 },
  infoValue: { flex: 1, fontSize: 13 },
  agenda: { borderRadius: 12, padding: 12, gap: 8 },
  agendaTitle: { flexDirection: "row", alignItems: "center", gap: 8 },
  agendaLabel: { fontSize: 13, fontFamily: "PlusJakartaSansSemiBold" },
  agendaText: { fontSize: 13, lineHeight: 19 },
  attendanceHeader: { gap: 14, marginBottom: 12 },
  attendanceTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  attendanceTitle: { flex: 1, gap: 3 },
  attendanceHint: { fontSize: 12 },
  memberCount: { fontSize: 12 },
  saveButton: { margin: 20 },
});
