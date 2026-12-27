import { Text } from "@/src/components/ui/text";
import { Chips, Pill } from "@/src/components/ui/design-kit";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { CalendarPlus, Check } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { ActivityIndicator, Button, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { loadMeetingData, type EdirMeeting } from "../data";
import { MeetingCard } from "./meeting-card";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { meetingStatusLabel, meetingTypeLabel } from "./meeting-labels";
import { Fab, SearchBox, SectionLabel } from "./meeting-ui";

type StatusFilter = "ALL" | "SCHEDULED" | "HELD" | "CLOSED" | "CANCELLED";

const meetingTypes = ["GENERAL_ASSEMBLY", "COMMITTEE", "SPECIAL", "OTHER"];

function timeOf(meeting: EdirMeeting) {
  const value = Date.parse(meeting.scheduledAt ?? meeting.heldAt ?? "");
  return Number.isFinite(value) ? value : 0;
}

function TypeFilterSheet({
  value,
  onSelect,
}: {
  value: string;
  onSelect: (value: string) => void;
}) {
  const { colors } = useTheme();
  const options = [
    { value: "ALL", label: i18n.t(translateKey(en.common.all)) },
    ...meetingTypes.map((type) => ({
      value: type,
      label: meetingTypeLabel(type),
    })),
  ];
  return (
    <View style={{ paddingBottom: 12 }}>
      {options.map((option, index) => {
        const selected = option.value === value;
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
            <Text
              disableTranslation
              style={[
                styles.sheetRowText,
                {
                  color: selected ? colors.primary : colors.onSurface,
                  fontFamily: selected
                    ? "PlusJakartaSansBold"
                    : "PlusJakartaSansMedium",
                },
              ]}
            >
              {option.label}
            </Text>
            {selected ? <Check size={18} color={colors.primary} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Meetings({
  tenantId,
  workspaceId,
  canManage = false,
  registerFilterAction,
}: {
  tenantId: string;
  workspaceId: string;
  canManage?: boolean;
  registerFilterAction?: (onPress?: () => void) => void;
}) {
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [type, setType] = useState("ALL");
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const query = useQuery({
    queryKey: ["edir-meetings", tenantId, workspaceId],
    queryFn: () => loadMeetingData(tenantId, workspaceId),
    retry: false,
  });

  const openTypeFilter = useCallback(() => {
    openBottomSheet({
      title: i18n.t(translateKey(en.edir.meeting.meetingType)),
      snapPoints: "auto",
      fitToContents: true,
      children: (
        <TypeFilterSheet
          value={type}
          onSelect={(next) => {
            setType(next);
            closeBottomSheet();
          }}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 20 },
      },
    });
  }, [closeBottomSheet, openBottomSheet, type]);

  useEffect(() => {
    registerFilterAction?.(openTypeFilter);
    return () => registerFilterAction?.(undefined);
  }, [openTypeFilter, registerFilterAction]);

  const { upcoming, past } = useMemo(() => {
    const term = search.trim().toLowerCase();
    const now = Date.now();
    const visible = (query.data?.meetings ?? []).filter(
      (meeting) =>
        (status === "ALL" || meeting.status === status) &&
        (type === "ALL" || meeting.meetingType === type) &&
        (!term ||
          `${meeting.title} ${meetingTypeLabel(meeting.meetingType)} ${meeting.location ?? ""}`
            .toLowerCase()
            .includes(term)),
    );
    const isUpcoming = (meeting: EdirMeeting) =>
      meeting.status === "SCHEDULED" && timeOf(meeting) >= now;
    return {
      upcoming: visible
        .filter(isUpcoming)
        .sort((a, b) => timeOf(a) - timeOf(b)),
      past: visible
        .filter((meeting) => !isUpcoming(meeting))
        .sort((a, b) => timeOf(b) - timeOf(a)),
    };
  }, [query.data?.meetings, search, status, type]);

  const openMeeting = (meeting: EdirMeeting) =>
    router.push({
      pathname: "/edir/meeting/[meetingId]",
      params: { meetingId: meeting.meetingId },
    });

  const statusOptions: { value: StatusFilter; label: string }[] = [
    { value: "ALL", label: i18n.t(translateKey(en.common.all)) },
    ...(["SCHEDULED", "HELD", "CLOSED", "CANCELLED"] as const).map((value) => ({
      value,
      label: meetingStatusLabel(value),
    })),
  ];
  const total = query.data?.meetings.length ?? 0;
  const empty = !upcoming.length && !past.length;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
          />
        }
      >
        <SearchBox
          value={search}
          onChangeText={setSearch}
          placeholder={i18n.t(translateKey(en.edir.meeting.searchMeetings))}
        />
        <Chips<StatusFilter>
          value={status}
          onChange={setStatus}
          options={statusOptions}
        />
        {type !== "ALL" ? (
          <View style={{ flexDirection: "row" }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setType("ALL")}
            >
              <Pill tone="neutral" label={`${meetingTypeLabel(type)}  ✕`} />
            </Pressable>
          </View>
        ) : null}

        {query.isLoading ? (
          <ActivityIndicator style={{ marginTop: 32 }} />
        ) : query.isError ? (
          <View style={styles.center}>
            <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
              {query.error instanceof Error
                ? query.error.message
                : i18n.t(translateKey(en.edir.governance.pleaseTryAgain))}
            </Text>
            <Button mode="outlined" onPress={() => void query.refetch()}>
              {i18n.t(translateKey(en.common.tryAgain))}
            </Button>
          </View>
        ) : empty ? (
          <View style={styles.center}>
            <Text
              disableTranslation
              style={[styles.emptyText, { color: colors.onSurfaceVariant }]}
            >
              {i18n.t(
                translateKey(
                  total
                    ? en.edir.meeting.noMeetingsMatchYourSearch
                    : en.edir.meeting.noMeetingsHaveBeenScheduled,
                ),
              )}
            </Text>
          </View>
        ) : (
          <>
            {upcoming.length ? (
              <SectionLabel
                title={i18n.t(translateKey(en.edir.meeting.upcoming))}
              />
            ) : null}
            {upcoming.length ? (
              <View>
                {upcoming.map((meeting, index) => (
                  <MeetingCard
                    key={meeting.meetingId}
                    meeting={meeting}
                    badge={index === 0 ? "solid" : "soft"}
                    first={index === 0}
                    last={index === upcoming.length - 1}
                    onPress={() => openMeeting(meeting)}
                  />
                ))}
              </View>
            ) : null}
            {past.length ? (
              <SectionLabel
                title={i18n.t(translateKey(en.edir.meeting.past))}
              />
            ) : null}
            {past.length ? (
              <View>
                {past.map((meeting, index) => (
                  <MeetingCard
                    key={meeting.meetingId}
                    meeting={meeting}
                    badge="muted"
                    first={index === 0}
                    last={index === past.length - 1}
                    onPress={() => openMeeting(meeting)}
                  />
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      {canManage ? (
        <Fab
          icon={CalendarPlus}
          label={i18n.t(translateKey(en.workspace.scheduleMeeting))}
          onPress={() => router.push("/edir/meeting-form")}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 84, gap: 8 },
  center: { alignItems: "center", gap: 8, paddingVertical: 28 },
  emptyText: { fontSize: scale(11.5), textAlign: "center" },
  sheetRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sheetRowText: { fontSize: scale(12) },
});
