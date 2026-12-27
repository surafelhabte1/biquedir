import { Text } from "@/src/components/ui/text";
import {
  IconTile,
  Pill,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import { MemberAvatar } from "@/src/components/common/member-avatar";
import { Check, CheckCheck, ChevronRight, Plus } from "lucide-react-native";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type {
  EdirMeeting,
  MeetingData,
  MeetingMember,
  GovernanceDecision,
} from "../data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import Button, { buttonMode } from "../../ui/button";
import {
  decisionTypeLabel,
  meetingStatusLabel,
  meetingTypeLabel,
} from "./meeting-labels";
import { CollapsibleText } from "../governance/decision-details";
import { formatWeekdayDateTime } from "../contributions/types";
import {
  decisionVisual,
  longDateTime,
  mediumDate,
  meetingStatusTone,
  Panel,
  plainText,
  SearchBox,
} from "./meeting-ui";

const RECORDED = ["PRESENT", "ABSENT", "EXCUSED"];

function Fact({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  /** Second line under the value, e.g. the Ethiopian date. */
  sub?: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.fact, { borderTopColor: colors.outlineVariant }]}>
      <Text
        disableTranslation
        style={[styles.factLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <View style={styles.factRight}>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.factValue, { color: colors.onSurface }]}
        >
          {value}
        </Text>
        {sub ? (
          <Text
            disableTranslation
            numberOfLines={2}
            style={[styles.factSub, { color: colors.primary }]}
          >
            {sub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function DecisionRow({
  decision,
  onPress,
  showMeeting = false,
}: {
  decision: GovernanceDecision;
  onPress?: () => void;
  showMeeting?: boolean;
}) {
  const { colors } = useTheme();
  const visual = decisionVisual(decision.decisionType);
  const subtitle = [
    showMeeting
      ? (decision.meetingTitle ??
        i18n.t(translateKey(en.edir.governance.generalDecision)))
      : decisionTypeLabel(decision.decisionType),
    decision.effectiveDate
      ? i18n.t(translateKey(en.edir.meeting.effectiveOn), {
          date: mediumDate(decision.effectiveDate),
        })
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={styles.decisionRow}
    >
      <IconTile icon={visual.icon} tone={visual.tone} size={34} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.decisionTitle, { color: colors.onSurface }]}
        >
          {plainText(decision.decisionText) ||
            decisionTypeLabel(decision.decisionType)}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.small, { color: colors.onSurfaceVariant }]}
        >
          {subtitle}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

export function MeetingDetailsView({
  meeting,
  decisions,
  onRecordDecision,
  onOpenDecision,
  onViewDecisions,
  onCancelMeeting,
  onRecordAttendance,
}: {
  meeting: EdirMeeting;
  decisions: GovernanceDecision[];
  onRecordDecision?: () => void;
  onOpenDecision: (decision: GovernanceDecision) => void;
  onViewDecisions?: () => void;
  onCancelMeeting?: () => void;
  onRecordAttendance?: () => void;
}) {
  const { colors } = useTheme();
  const present = meeting.attendance.filter(
    (row) => row.status === "PRESENT",
  ).length;
  const recorded = meeting.attendance.some((row) =>
    RECORDED.includes(row.status),
  );

  return (
    <ScrollView contentContainerStyle={styles.detailsContent}>
      <Panel style={{ gap: 14 }}>
        <View style={[styles.pills, { justifyContent: "space-between" }]}>
          <Pill label={meetingTypeLabel(meeting.meetingType)} tone="neutral" />
          <Pill
            label={meetingStatusLabel(meeting.status)}
            tone={meetingStatusTone(meeting.status)}
          />
        </View>
        <View style={styles.facts}>
          <Fact
            label={i18n.t(translateKey(en.edir.meeting.scheduled))}
            value={longDateTime(meeting.scheduledAt)}
            sub={
              meeting.scheduledAt
                ? formatWeekdayDateTime(meeting.scheduledAt)
                : undefined
            }
          />
          <Fact
            label={i18n.t(translateKey(en.common.location))}
            value={meeting.location || i18n.t(translateKey(en.common.notSet))}
          />
          <Fact
            label={i18n.t(translateKey(en.edir.meeting.invited))}
            value={i18n.t(translateKey(en.edir.meeting.invitedCount), {
              count: meeting.attendance.length,
            })}
          />
          {meeting.heldAt ? (
            <Fact
              label={i18n.t(translateKey(en.edir.meeting.heldOn))}
              value={longDateTime(meeting.heldAt)}
              sub={formatWeekdayDateTime(meeting.heldAt)}
            />
          ) : (
            <Fact
              label={i18n.t(translateKey(en.edir.meeting.present))}
              value={
                recorded
                  ? String(present)
                  : i18n.t(translateKey(en.edir.meeting.notRecorded))
              }
            />
          )}
        </View>
      </Panel>

      {meeting.agenda ? (
        <Panel style={{ gap: 8 }}>
          <Text
            disableTranslation
            style={[styles.panelTitle, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.edir.meeting.agenda))}
          </Text>
          <CollapsibleText text={meeting.agenda} />
        </Panel>
      ) : null}

      <Panel style={{ gap: 6 }}>
        <View style={styles.panelHeader}>
          <Text
            disableTranslation
            style={[styles.panelTitle, { color: colors.onSurface }]}
          >
            {i18n.t(translateKey(en.edir.meeting.decisionsTitle))}
          </Text>
          {onRecordDecision ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              onPress={onRecordDecision}
              style={styles.link}
            >
              <Plus size={16} color={colors.primary} />
              <Text
                disableTranslation
                style={[styles.linkText, { color: colors.primary }]}
              >
                {i18n.t(translateKey(en.edir.meeting.recordDecision))}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {decisions.length ? (
          decisions
            .slice(0, 3)
            .map((decision) => (
              <DecisionRow
                key={decision.decisionId}
                decision={decision}
                onPress={() => onOpenDecision(decision)}
              />
            ))
        ) : (
          <Text
            disableTranslation
            style={[styles.small, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(translateKey(en.edir.meeting.noDecisionsYet))}
          </Text>
        )}
        {decisions.length && onViewDecisions ? (
          <Pressable
            accessibilityRole="button"
            onPress={onViewDecisions}
            style={[styles.viewAll, { borderTopColor: colors.outlineVariant }]}
          >
            <Text
              disableTranslation
              style={[styles.linkText, { color: colors.primary }]}
            >
              {i18n.t(translateKey(en.edir.meeting.viewDecisions))}
            </Text>
            <ChevronRight size={18} color={colors.onSurfaceVariant} />
          </Pressable>
        ) : null}
      </Panel>

      {onCancelMeeting || onRecordAttendance ? (
        <View style={styles.actions}>
          {onCancelMeeting ? (
            <View style={{ flex: 1 }}>
              <Button
                mode={buttonMode.OUTLINE}
                title={translateKey(en.edir.meeting.cancelMeeting)}
                onPress={onCancelMeeting}
                textColor={colors.error}
                style={{ borderColor: colors.errorContainer, marginBottom: 0 }}
              />
            </View>
          ) : null}
          {onRecordAttendance ? (
            <View style={{ flex: 1 }}>
              <Button
                mode={buttonMode.CONTAINED}
                title={translateKey(en.edir.meeting.recordAttendance)}
                onPress={onRecordAttendance}
                style={{ marginBottom: 0 }}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const statusOptions: { value: string; label: string; tone: Tone }[] = [
  { value: "PRESENT", label: en.edir.meeting.present, tone: "success" },
  { value: "ABSENT", label: en.edir.meeting.absent, tone: "danger" },
  { value: "EXCUSED", label: en.edir.meeting.excused, tone: "warning" },
];

function AttendanceSheet({
  member,
  value,
  onSelect,
}: {
  member: MeetingMember;
  value: string;
  onSelect: (value: string) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  return (
    <View style={{ paddingBottom: 16 }}>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[
          styles.small,
          { color: colors.onSurfaceVariant, marginBottom: 4 },
        ]}
      >
        {member.name} · {i18n.t(translateKey(en.edir.memberstsx.member))}
        {member.memberNumber}
      </Text>
      {statusOptions.map((option, index) => {
        const selected = option.value === value;
        const tone = toneColors(theme, option.tone);
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            onPress={() => onSelect(option.value)}
            style={[
              styles.sheetRow,
              index > 0 && {
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.outlineVariant,
              },
            ]}
          >
            <View style={[styles.sheetDot, { backgroundColor: tone.fg }]} />
            <Text
              disableTranslation
              style={[
                styles.sheetText,
                {
                  color: colors.onSurface,
                  fontFamily: selected
                    ? "PlusJakartaSansBold"
                    : "PlusJakartaSansMedium",
                },
              ]}
            >
              {i18n.t(translateKey(option.label))}
            </Text>
            {selected ? <Check size={18} color={colors.primary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function AttendanceRow({
  member,
  tenantId,
  value,
  onChange,
  disabled,
  first,
  last,
}: {
  member: MeetingMember;
  tenantId: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  first: boolean;
  last: boolean;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const option = statusOptions.find((item) => item.value === value);

  function openSheet() {
    openBottomSheet({
      title: i18n.t(translateKey(en.edir.meeting.attendance)),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
      children: (
        <AttendanceSheet
          member={member}
          value={value}
          onSelect={(next) => {
            onChange(next);
            closeBottomSheet();
          }}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20 },
      },
    });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${member.name}: ${option ? i18n.t(translateKey(option.label)) : i18n.t(translateKey(en.edir.meeting.notRecorded))}`}
      disabled={disabled}
      onPress={openSheet}
      style={[
        styles.attendanceRow,
        {
          backgroundColor: colors.surface,
          borderColor: colors.outlineVariant,
        },
        first ? styles.rowFirst : { borderTopWidth: 0 },
        last && styles.rowLast,
      ]}
    >
      <View
        style={[
          styles.rowInner,
          styles.memberLine,
          !first && {
            borderTopColor: colors.outlineVariant,
            borderTopWidth: StyleSheet.hairlineWidth,
          },
        ]}
      >
        <MemberAvatar
          name={member.name}
          tenantId={tenantId}
          avatarUri={member.avatarUri}
          size={30}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.memberName, { color: colors.onSurface }]}
          >
            {member.name}
          </Text>
          <Text
            disableTranslation
            style={[styles.small, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(translateKey(en.edir.memberstsx.member))}
            {member.memberNumber}
          </Text>
        </View>
        <Pill
          label={
            option
              ? i18n.t(translateKey(option.label))
              : i18n.t(translateKey(en.edir.meeting.notRecorded))
          }
          tone={option?.tone ?? "neutral"}
        />
        {disabled ? null : (
          <ChevronRight size={18} color={colors.onSurfaceVariant} />
        )}
      </View>
    </Pressable>
  );
}

export function MeetingAttendanceView({
  meeting,
  data,
  tenantId,
  canManage,
  saving,
  onSaveAttendance,
  onCloseMeeting,
}: {
  meeting: EdirMeeting;
  data: MeetingData;
  tenantId: string;
  canManage: boolean;
  saving: boolean;
  onSaveAttendance: (
    attendance: { membershipId: string; status: string }[],
  ) => void;
  onCloseMeeting?: () => void;
}) {
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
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
  const existingAttendance = useMemo(
    () =>
      new Map(meeting.attendance.map((row) => [row.membershipId, row.status])),
    [meeting.attendance],
  );
  const scopedMembers = useMemo(
    () =>
      data.members.filter((member) =>
        existingAttendance.has(member.membershipId),
      ),
    [data.members, existingAttendance],
  );
  const statusOf = (membershipId: string) =>
    attendance[membershipId] ?? existingAttendance.get(membershipId) ?? "";
  const term = search.trim().toLowerCase();
  const visible = term
    ? scopedMembers.filter((member) =>
        `${member.name} ${member.memberNumber}`.toLowerCase().includes(term),
      )
    : scopedMembers;

  const canEditAttendance = canManage && meeting.status !== "CLOSED";
  const allMembersPresent =
    scopedMembers.length > 0 &&
    scopedMembers.every(
      (member) => statusOf(member.membershipId) === "PRESENT",
    );
  const hasAttendanceChanges = scopedMembers.some(
    (member) =>
      statusOf(member.membershipId) !==
      (existingAttendance.get(member.membershipId) ?? ""),
  );
  const markAllDisabled =
    !canEditAttendance || saving || !scopedMembers.length || allMembersPresent;
  const resetDisabled = !canEditAttendance || saving || !hasAttendanceChanges;

  const header = (
    <View style={{ gap: 8, marginBottom: 12 }}>
      {canEditAttendance ? (
        <View style={styles.toolRow}>
          <Pressable
            accessibilityRole="button"
            disabled={markAllDisabled}
            onPress={() =>
              setAttendance((current) => ({
                ...current,
                ...Object.fromEntries(
                  scopedMembers.map((member) => [
                    member.membershipId,
                    "PRESENT",
                  ]),
                ),
              }))
            }
            style={[
              styles.toolButton,
              {
                flex: 1,
                borderColor: colors.outlineVariant,
                backgroundColor: colors.surface,
              },
              markAllDisabled && styles.disabled,
            ]}
          >
            <CheckCheck size={18} color={colors.primary} />
            <Text
              disableTranslation
              style={[styles.linkText, { color: colors.primary }]}
            >
              {i18n.t(translateKey(en.edir.meeting.markAllAsPresent))}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={resetDisabled}
            onPress={() =>
              setAttendance(
                Object.fromEntries(
                  meeting.attendance.map((row) => [
                    row.membershipId,
                    row.status,
                  ]),
                ),
              )
            }
            style={[
              styles.toolButton,
              {
                paddingHorizontal: 18,
                borderColor: colors.outlineVariant,
                backgroundColor: colors.surface,
              },
              resetDisabled && styles.disabled,
            ]}
          >
            <Text
              disableTranslation
              style={[styles.linkText, { color: colors.primary }]}
            >
              {i18n.t(translateKey(en.edir.meeting.resetAttendance))}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <SearchBox
        value={search}
        onChangeText={setSearch}
        placeholder={i18n.t(translateKey(en.edir.meeting.searchMembers))}
      />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={visible}
        keyExtractor={(item) => item.membershipId}
        contentContainerStyle={styles.attendanceContent}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text
            disableTranslation
            style={[styles.empty, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(
              translateKey(
                !scopedMembers.length
                  ? meeting.attendance.length
                    ? en.edir.meeting.noActiveMembersAreAvailable
                    : en.edir.meeting.noMembersSelectedForThisMeeting
                  : en.members.noMembersMatchTheseFilters,
              ),
            )}
          </Text>
        }
        renderItem={({ item, index }) => (
          <AttendanceRow
            member={item}
            tenantId={tenantId}
            disabled={!canEditAttendance || saving}
            value={statusOf(item.membershipId)}
            first={index === 0}
            last={index === visible.length - 1}
            onChange={(value) =>
              setAttendance((current) => ({
                ...current,
                [item.membershipId]: value,
              }))
            }
          />
        )}
      />
      {canEditAttendance ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.surface,
              borderTopColor: colors.outlineVariant,
            },
          ]}
        >
          {onCloseMeeting ? (
            <View style={{ flex: 2 }}>
              <Button
                mode={buttonMode.OUTLINE}
                title={translateKey(en.edir.meeting.closeMeeting2)}
                onPress={onCloseMeeting}
                disabled={saving}
                textColor={colors.primary}
                style={{ marginBottom: 0 }}
              />
            </View>
          ) : null}
          <View style={{ flex: 3 }}>
            <Button
              mode={buttonMode.CONTAINED}
              title={translateKey(en.edir.meeting.saveAttendance)}
              loading={saving}
              // Enabled once at least one member has Present, Absent or
              // Excused and something differs from what is saved.
              disabled={
                saving ||
                !hasAttendanceChanges ||
                !scopedMembers.some((member) =>
                  RECORDED.includes(statusOf(member.membershipId)),
                )
              }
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
              style={{ marginBottom: 0, borderRadius: 10 }}
              contentStyle={{ height: 40 }}
              labelStyle={{ fontSize: scale(12), marginVertical: 0 }}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  detailsContent: { padding: 12, paddingBottom: 24, gap: 8 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  facts: { gap: 0 },
  fact: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  factLabel: { fontSize: scale(11.5) },
  factRight: { flex: 1, alignItems: "flex-end", gap: 2 },
  factSub: { fontSize: scale(10.5), textAlign: "right" },
  factValue: {
    textAlign: "right",
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  panelHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 2,
  },
  panelTitle: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
  link: { flexDirection: "row", alignItems: "center", gap: 4 },
  linkText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  decisionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
  },
  decisionTitle: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  small: { fontSize: scale(10.5) },
  viewAll: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  actions: { flexDirection: "row", gap: 8, marginTop: 4 },
  toolRow: { flexDirection: "row", gap: 8 },
  toolButton: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  disabled: { opacity: 0.45 },
  attendanceContent: { padding: 12, paddingBottom: 24 },
  attendanceRow: { borderWidth: 1, paddingHorizontal: 11 },
  rowFirst: { borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  rowLast: { borderBottomLeftRadius: 16, borderBottomRightRadius: 16 },
  rowInner: { paddingVertical: 9, gap: 8 },
  memberLine: { flexDirection: "row", alignItems: "center", gap: 8 },
  memberName: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  sheetRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sheetDot: { width: 10, height: 10, borderRadius: 5 },
  sheetText: { flex: 1, fontSize: scale(13) },
  statusTrack: { flexDirection: "row", padding: 2, borderRadius: 10 },
  statusItem: {
    flex: 1,
    minHeight: 28,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  statusText: { fontSize: scale(9.5) },
  empty: { textAlign: "center", paddingVertical: 32, fontSize: scale(11.5) },
  footer: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
