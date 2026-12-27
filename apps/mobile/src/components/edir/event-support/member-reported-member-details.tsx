import { Index as Header } from "@/src/components/common/header";
import type { SearchableListItem } from "@/src/components/common/workspace-members";
import {
  Card,
  IconTile,
  Pill,
  statusTone,
  type Tone,
  toneColors,
} from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { CircleX, Frown } from "lucide-react-native";
import { router } from "expo-router";
import { useMemo } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  formatLabel,
  type DeathEvent,
  type EventMembership,
  type SupportCase,
} from "./events-support-model";
import { initials } from "./report-detail-sections";
import { formatDate as formatEthiopianDate } from "../contributions/types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type ReportRow = SearchableListItem & {
  event: DeathEvent;
};

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

function reportTone(status: string): Tone {
  if (status === "PENDING_REVIEW") return "warning";
  if (status === "CONFIRMED" || status === "OPEN") return "primary";
  return statusTone(status);
}

function useMemberReports(events: DeathEvent[], membershipId: string) {
  return useMemo<ReportRow[]>(
    () =>
      events
        .filter(
          (event) =>
            event.membershipId === membershipId ||
            (!event.membershipId && event.eventId === membershipId),
        )
        .sort((left, right) => right.reportedAt.localeCompare(left.reportedAt))
        .map((event) => ({
          id: event.eventId,
          name: event.subjectName,
          searchText: `${event.subjectName} ${event.memberNumber ?? ""} ${event.description ?? ""} ${event.status}`,
          event,
        })),
    [events, membershipId],
  );
}

/** Avatar, member name and "Member #N": for a header or a sheet title. */
export function MemberReportsTitle({
  name,
  number,
  subtitle,
  onPrimary = false,
}: {
  name: string;
  number?: string;
  /** Replaces the "Member #" line, e.g. the family event count. */
  subtitle?: string;
  onPrimary?: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const avatar = onPrimary
    ? { bg: "rgba(255,255,255,0.18)", fg: colors.onPrimary }
    : toneColors(theme, "primary");
  const textColor = onPrimary ? colors.onPrimary : colors.onSurface;
  return (
    <View style={styles.headerTitle}>
      <View style={[styles.headerAvatar, { backgroundColor: avatar.bg }]}>
        <Text
          disableTranslation
          style={[styles.headerAvatarText, { color: avatar.fg }]}
        >
          {initials(name || "?")}
        </Text>
      </View>
      <View style={styles.copy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.headerName, { color: textColor }]}
        >
          {name || i18n.t(translateKey(en.edir.eventsupport.reportsForMember))}
        </Text>
        {subtitle || number ? (
          <Text
            disableTranslation
            numberOfLines={1}
            style={[
              styles.headerSub,
              { color: onPrimary ? colors.onPrimary : colors.onSurfaceVariant },
            ]}
          >
            {subtitle ??
              tr(en.edir.eventsupport.detail.memberNumber, { number })}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/** The member's reports as cards; tapping one opens its report details. */
export function MemberReportsList({
  tenantId,
  membershipId,
  events,
  memberships = [],
  onOpenReport,
}: {
  tenantId: string;
  membershipId: string;
  events: DeathEvent[];
  memberships?: EventMembership[];
  /** Runs before navigating to a report (e.g. to close a bottom sheet). */
  onOpenReport?: () => void;
}) {
  const { colors } = useTheme();
  const membership = memberships.find(
    (item) => item.membershipId === membershipId,
  );
  const reports = useMemberReports(events, membershipId);
  const renderReport = (item: ReportRow) => {
    const { event } = item;
    const relationship = membership?.people.find(
      (person) => person.userId === event.subjectUserId,
    )?.relationship;
    const rejected = event.status === "REJECTED";
    return (
      <Card
        accessibilityLabel={`${event.subjectName}, ${formatLabel(event.status)}`}
        onPress={() => {
          onOpenReport?.();
          router.push({
            pathname: "/edir/events-support/report/[eventId]",
            params: {
              eventId: event.eventId,
              membershipId,
              tenantId,
            },
          });
        }}
        style={styles.card}
      >
        <View style={styles.row}>
          <IconTile
            icon={rejected ? CircleX : Frown}
            tone={rejected ? "neutral" : "danger"}
            size={32}
          />
          <View style={styles.copy}>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.title, { color: colors.onSurface }]}
            >
              {relationship
                ? `${event.subjectName} · ${formatLabel(relationship)}`
                : event.subjectName}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.sub, { color: colors.onSurfaceVariant }]}
            >
              {`${new Date(event.reportedAt).toLocaleDateString()} / ${formatEthiopianDate(event.reportedAt)}`}
            </Text>
          </View>
          <Pill
            label={formatLabel(event.status)}
            tone={reportTone(event.status)}
          />
        </View>
        {rejected ? (
          <Text
            disableTranslation
            style={[styles.sub, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.eventsupport.detail.notAccepted)}
          </Text>
        ) : null}
      </Card>
    );
  };

  return (
    <View style={styles.listBody}>
      {reports.length ? (
        reports.map((item) => <View key={item.id}>{renderReport(item)}</View>)
      ) : (
        <Text
          disableTranslation
          style={[styles.empty, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(translateKey(en.edir.eventsupport.noReportsForThisMember))}
        </Text>
      )}
    </View>
  );
}

export function MemberReportedMemberDetails({
  tenantId,
  membershipId,
  memberName,
  events,
  memberships = [],
  refreshing,
  onRefresh,
}: {
  tenantId: string;
  membershipId: string;
  memberName: string;
  events: DeathEvent[];
  cases?: SupportCase[];
  memberships?: EventMembership[];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { colors } = useTheme();
  const membership = memberships.find(
    (item) => item.membershipId === membershipId,
  );
  const reports = useMemberReports(events, membershipId);

  return (
    <View className="flex-1">
      <Header
        showBackIcon
        title={
          <MemberReportsTitle
            onPrimary
            name={memberName || membership?.memberName || ""}
            number={membership?.memberNumber ?? reports[0]?.event.memberNumber}
          />
        }
      />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        contentContainerStyle={styles.list}
      >
        <MemberReportsList
          tenantId={tenantId}
          membershipId={membershipId}
          events={events}
          memberships={memberships}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  headerTitle: { flexDirection: "row", alignItems: "center", gap: 10 },
  headerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  listBody: { gap: 10, paddingVertical: 4 },
  headerAvatarText: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
  headerName: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  headerSub: { fontSize: scale(10.5) },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  empty: { fontSize: scale(11.5), textAlign: "center", paddingVertical: 24 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  sub: { fontSize: scale(10.5) },
  card: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 0,
    borderWidth: 1,
    borderRadius: 14,
    shadowOpacity: 0,
    elevation: 0,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
});
