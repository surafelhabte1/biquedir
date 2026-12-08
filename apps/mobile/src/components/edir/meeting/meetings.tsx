import FlatList from "@/src/components/common/flat-list";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import { ActivityIndicator, Button, useTheme } from "react-native-paper";
import { loadMeetingData, type EdirMeeting } from "../data";
import { MeetingCard } from "./meeting-card";
import { CalendarDays, Search, X } from "lucide-react-native";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

export function Meetings({
  tenantId,
  workspaceId,
}: {
  tenantId: string;
  workspaceId: string;
}) {
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["edir-meetings", tenantId, workspaceId],
    queryFn: () => loadMeetingData(tenantId, workspaceId),
    retry: false,
  });
  const visibleMeetings = useMemo(
    () =>
      (data?.meetings ?? []).filter((meeting) =>
        `${meeting.title} ${meeting.meetingType} ${meeting.location ?? ""}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
      ),
    [data?.meetings, search],
  );

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.loadingIcon,
            { backgroundColor: colors.secondaryContainer },
          ]}
        >
          <CalendarDays size={26} color={colors.primary} />
        </View>
        <ActivityIndicator color={colors.primary} />
        <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
          {translateKey(en.edir.meeting.loadingMeetings)}
        </Text>
      </View>
    );
  }

  if (isError || !data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.errorCard,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <View
            style={[
              styles.errorIcon,
              { backgroundColor: colors.errorContainer },
            ]}
          >
            <CalendarDays size={24} color={colors.error} />
          </View>
          <Text
            disableTranslation
            style={[styles.errorTitle, { color: colors.onSurface }]}
          >
            {translateKey(en.edir.meeting.meetingsUnavailable)}
          </Text>
          <Text
            disableTranslation
            style={[styles.errorMessage, { color: colors.onSurfaceVariant }]}
          >
            {error instanceof Error
              ? error.message
              : translateKey(en.edir.meeting.meetingsCouldNotBeLoadedPleaseTryAgain)}
          </Text>
          <Button
            mode="contained"
            onPress={() => void refetch()}
            style={styles.retryButton}
            icon="refresh"
          >
            {i18n.t(translateKey(en.common.tryAgain))}</Button>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
    >
      <FlatList<EdirMeeting>
        data={visibleMeetings}
        alternateRowStyle={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        keyExtractor={(meeting) => meeting.meetingId}
        emptyDataTitle={
          search
            ? "No meetings match your search."
            : "No meetings have been scheduled."
        }
        contentContainerStyle={styles.listContent}
        header={
          <View style={styles.heading}>
            <View style={styles.titleContent}>
              <Text
                disableTranslation
                style={[styles.title, { color: colors.onSurface }]}
              >
                {translateKey(en.edir.meetings, "edir.meetings")}
              </Text>
              <Text
                disableTranslation
                style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.edir.meeting.browseAndManageYourScheduledMeetings)}
              </Text>
            </View>
            <View style={styles.searchRow}>
              <View style={styles.searchInput}>
                <TextInput
                  label={translateKey(en.edir.meeting.searchMeetings)}
                  value={search}
                  onChangeText={setSearch}
                  mode={textInputMode.OUTLINE}
                  style={styles.search}
                  right={() => (
                    <Search size={18} color={colors.onSurfaceVariant} />
                  )}
                />
              </View>
              {search ? (
                <TouchableOpacity
                  onPress={() => setSearch("")}
                  accessibilityLabel={translateKey(en.edir.meeting.clearMeetingSearch)}
                  style={[
                    styles.clearButton,
                    { backgroundColor: colors.surfaceVariant },
                  ]}
                >
                  <X size={18} color={colors.onSurfaceVariant} />
                </TouchableOpacity>
              ) : null}
            </View>
            <View style={styles.resultRow}>
              <Text
                disableTranslation
                style={[styles.sectionLabel, { color: colors.onSurface }]}
              >
                {search ? translateKey(
                  en.edir.meeting.searchResults,
                ) : translateKey(
                  en.edir.meeting.allMeetings,
                )}
              </Text>
              <View
                style={[
                  styles.resultCount,
                  { backgroundColor: colors.surfaceVariant },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    styles.resultCountText,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {visibleMeetings.length}
                </Text>
              </View>
            </View>
          </View>
        }
        renderItem={({ item }) => (
          <MeetingCard
            meeting={item}
            onPress={() =>
              router.push({
                pathname: "/edir/meeting/[meetingId]",
                params: { meetingId: item.meetingId },
              })
            }
          />
        )}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    padding: 24,
  },
  loadingIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  errorCard: {
    width: "100%",
    alignItems: "center",
    padding: 24,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
  },
  errorIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  errorTitle: { fontSize: 17, fontFamily: "PlusJakartaSansSemiBold" },
  errorMessage: { fontSize: 13, textAlign: "center", lineHeight: 19 },
  retryButton: { marginTop: 4, borderRadius: 10 },
  listContent: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24 },
  heading: {
    gap: 16,
    marginBottom: 8,
  },
  titleContent: { gap: 4, paddingTop: 1 },
  title: { fontSize: 21, fontFamily: "PlusJakartaSansSemiBold" },
  subtitle: { fontSize: 12, lineHeight: 17 },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  searchInput: { flex: 1 },
  search: { marginTop: 0, marginBottom: 0 },
  clearButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  sectionLabel: { fontSize: 14, fontFamily: "PlusJakartaSansSemiBold" },
  resultCount: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  resultCountText: { fontSize: 12, fontWeight: "600" },
});
