import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { Text } from "@/src/components/ui/text";
import { CalendarDays, ClipboardList } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Button, Card, useTheme } from "react-native-paper";
import type {
  EdirMeeting,
  MeetingData,
  MeetingMember,
  GovernanceDecision,
} from "../data";
import { InfoRow } from "@/src/components/common/workspace-components";
import { MeetingAttendanceRow } from "./meeting-attendance-row";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { meetingStatusLabel, meetingTypeLabel } from "./meeting-labels";
import { DecisionDetails } from "../governance/decision-details";
import { scale } from "react-native-size-matters";

function dateLabel(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

type AttendanceListItem = MeetingMember & {
  id: string;
  status: string;
  searchText: string;
};

export function MeetingDetail({
  meeting,
  data,
  tenantId,
  canManage,
  saving,
  onSaveAttendance,
  decisions = [],
  activeTab = "details",
  onDecisionAction,
}: {
  meeting: EdirMeeting;
  data: MeetingData;
  tenantId: string;
  canManage: boolean;
  saving: boolean;
  onSaveAttendance: (
    attendance: { membershipId: string; status: string }[],
  ) => void;
  decisions?: GovernanceDecision[];
  activeTab?: "details" | "attendance";
  onDecisionAction?: () => void;
}) {
  const { colors } = useTheme();
  const [attendancePage, setAttendancePage] = useState(1);
  const [attendancePageSize, setAttendancePageSize] = useState(10);
  const [attendance, setAttendance] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      meeting.attendance.map((row) => [row.membershipId, row.status]),
    ),
  );
  useEffect(() => {
    setAttendance(
      Object.fromEntries(
        meeting.attendance.map((row) => [row.membershipId, row.status]),
      ),
    );
  }, [meeting.attendance]);
  const existingAttendance = new Map(
    meeting.attendance.map((row) => [row.membershipId, row.status]),
  );
  const scopedMembers = data.members.filter((member) =>
    existingAttendance.has(member.membershipId),
  );
  const attendanceItems: AttendanceListItem[] = scopedMembers.map((member) => {
    const status =
      attendance[member.membershipId] ??
      existingAttendance.get(member.membershipId) ??
      "INVITED";
    return {
      ...member,
      id: member.membershipId,
      status: status || "INVITED",
      searchText: `${member.name} ${member.memberNumber}`,
    };
  });
  const attendanceFilterOptions = [
    {
      value: "INVITED",
      label: i18n.t(translateKey(en.common.notRecorded)),
    },
    {
      value: "PRESENT",
      label: i18n.t(translateKey(en.edir.meeting.present)),
    },
    {
      value: "ABSENT",
      label: i18n.t(translateKey(en.edir.meeting.absent)),
    },
    {
      value: "EXCUSED",
      label: i18n.t(translateKey(en.edir.meeting.excused)),
    },
  ];

  const canEditAttendance = canManage && meeting.status !== "CLOSED";
  const allMembersPresent =
    scopedMembers.length > 0 &&
    scopedMembers.every(
      (member) =>
        (attendance[member.membershipId] ??
          existingAttendance.get(member.membershipId)) === "PRESENT",
    );
  const hasAttendanceChanges = scopedMembers.some((member) => {
    const membershipId = member.membershipId;
    const currentStatus =
      attendance[membershipId] ?? existingAttendance.get(membershipId) ?? "";
    const savedStatus = existingAttendance.get(membershipId) ?? "";
    return currentStatus !== savedStatus;
  });
  const attendanceToolbarActions = (
    <View style={styles.attendanceActions}>
      <Button
        mode="text"
        disabled={
          !canEditAttendance ||
          saving ||
          !scopedMembers.length ||
          allMembersPresent
        }
        onPress={() =>
          setAttendance((current) => ({
            ...current,
            ...Object.fromEntries(
              scopedMembers.map((member) => [member.membershipId, "PRESENT"]),
            ),
          }))
        }
        style={styles.attendanceAction}
        labelStyle={styles.attendanceActionLabel}
      >
        {i18n.t(translateKey(en.edir.meeting.markAllAsPresent))}
      </Button>
      <Button
        mode="text"
        disabled={!canEditAttendance || saving || !hasAttendanceChanges}
        onPress={() =>
          setAttendance(
            Object.fromEntries(
              meeting.attendance.map((row) => [row.membershipId, row.status]),
            ),
          )
        }
        style={styles.attendanceAction}
        labelStyle={styles.attendanceActionLabel}
      >
        {i18n.t(translateKey(en.edir.meeting.resetAttendance))}
      </Button>
    </View>
  );
  const saveButton = canEditAttendance ? (
    <Button
      mode="contained"
      onPress={() =>
        onSaveAttendance(
          scopedMembers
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
        !scopedMembers.some(
          (member) =>
            attendance[member.membershipId] ??
            existingAttendance.get(member.membershipId),
        )
      }
      style={styles.saveButton}
    >
      {i18n.t(translateKey(en.edir.meeting.saveAttendance))}
    </Button>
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
                {meetingTypeLabel(meeting.meetingType)}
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
                {meetingStatusLabel(meeting.status)}
              </Text>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.outline }]} />

          <View style={styles.meetingInfo}>
            <InfoRow
              label={translateKey(
                en.edir.meeting.scheduled,
                "edir.meeting.scheduled",
              )}
              value={dateLabel(meeting.scheduledAt)}
            />
            <InfoRow
              label={translateKey(en.edir.meeting.held, "edir.meeting.held")}
              value={dateLabel(meeting.heldAt)}
            />
            <InfoRow
              label={translateKey(en.common.location)}
              value={meeting.location || translateKey(en.common.notSet)}
            />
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
              <DecisionDetails text={meeting.agenda} />
            </View>
          ) : null}

          {onDecisionAction ? (
            <InfoRow
              label={translateKey(en.edir.meeting.meetingDecision)}
              value={() => (
                <Button mode="text" onPress={onDecisionAction}>
                  {decisions.length
                    ? i18n.t(translateKey(en.edir.meeting.viewDecisions))
                    : i18n.t(translateKey(en.edir.meeting.recordDecision))}
                </Button>
              )}
            />
          ) : null}
        </Card.Content>
      </Card>
    </View>
  );
  const attendanceList = (
    <View style={styles.screen}>
      <SearchableFilterListScreen<AttendanceListItem>
        items={attendanceItems}
        totalCount={attendanceItems.length}
        page={attendancePage}
        pageSize={attendancePageSize}
        onPageChange={setAttendancePage}
        onPageSizeChange={(pageSize) => {
          setAttendancePageSize(pageSize);
          setAttendancePage(1);
        }}
        collapsible
        onSearch={() => setAttendancePage(1)}
        clientSidePagination
        defaultPageSize={10}
        title={i18n.t(translateKey(en.edir.meeting.attendance))}
        itemLabel={i18n.t(translateKey(en.common.members))}
        searchPlaceholder={i18n.t(translateKey(en.members.searchMembers))}
        filterLabel={i18n.t(translateKey(en.common.status))}
        filterSheetTitle={i18n.t(translateKey(en.edir.meeting.attendance))}
        filterOptions={attendanceFilterOptions}
        matchesFilter={(item, filterValue) => item.status === filterValue}
        allFilterLabel={i18n.t(translateKey(en.common.all))}
        emptyTitle={i18n.t(
          translateKey(
            meeting.attendance.length
              ? en.edir.meeting.noActiveMembersAreAvailable
              : en.edir.meeting.noMembersSelectedForThisMeeting,
          ),
        )}
        emptyMessage={i18n.t(
          translateKey(
            meeting.attendance.length
              ? en.edir.meeting.noActiveMembersAreAvailable
              : en.edir.meeting.noMembersSelectedForThisMeeting,
          ),
        )}
        noResultsMessage={i18n.t(
          translateKey(en.members.noMembersMatchTheseFilters),
        )}
        toolbarActions={attendanceToolbarActions}
        renderItem={(item) => (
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
      />
      {saveButton}
    </View>
  );

  if (canManage && activeTab === "attendance")
    return <View style={styles.screen}>{attendanceList}</View>;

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
  title: { fontSize: scale(17), fontFamily: "PlusJakartaSansSemiBold" },
  type: { fontSize: scale(12), textTransform: "capitalize" },
  meetingStatus: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusText: {
    fontSize: scale(11),
    fontWeight: "600",
    textTransform: "capitalize",
  },
  divider: { height: StyleSheet.hairlineWidth },
  meetingInfo: { gap: 14 },
  infoRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  infoLabel: { width: 74, fontSize: scale(12) },
  infoValue: { flex: 1, fontSize: scale(13) },
  agenda: { borderRadius: 12, padding: 12, gap: 8 },
  agendaTitle: { flexDirection: "row", alignItems: "center", gap: 8 },
  agendaLabel: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  saveButton: { margin: 20 },
  attendanceActions: { flexDirection: "row", gap: 12 },
  attendanceAction: { flex: 1 },
  attendanceActionLabel: { fontSize: scale(12) },
});
