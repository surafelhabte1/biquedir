import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  CalendarDays,
  ChevronRight,
  HandCoins,
  HeartHandshake,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import type { EdirMemberDashboard } from "../../../../../../packages/contracts/src/platform/member-portal";
import { Index as Header } from "@/src/components/common/header";
import { getWorkspaceHeaderActions } from "@/src/components/common/workspace-header-actions";
import {
  InfoRow,
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useUserStore } from "@/src/store/auth.store";
import { useTenantStore } from "@/src/store/tenant.store";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { DashboardCard, DashboardEmpty } from "./dashboard-card";
import { money, typeLabel, useToneColors, type DashboardTone } from "./format";
import { formatWeekdayDate, obligationTypeName } from "../contributions/types";
import { meetingTypeLabel } from "../meeting/meeting-labels";
import { memberOverviewSummary } from "./member-overview-model";

function Metric({
  label,
  value,
  hint,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
  tone: DashboardTone;
}) {
  const { colors } = useTheme();
  const accent = useToneColors(tone);
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}. ${hint}`}
      style={[
        styles.metric,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.metricSummary}>
        <View style={[styles.icon, { backgroundColor: accent.bg }]}>
          <Icon size={16} color={accent.fg} />
        </View>
        <View style={styles.metricCopy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.metricValue, { color: accent.fg }]}
          >
            {value}
          </Text>
          <Text
            disableTranslation
            numberOfLines={2}
            style={[styles.metricLabel, { color: colors.onSurface }]}
          >
            {label}
          </Text>
        </View>
      </View>
      <View
        style={[
          styles.metricHintBadge,
          { backgroundColor: colors.surfaceVariant },
        ]}
      >
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.metricHint, { color: colors.onSurfaceVariant }]}
        >
          {hint}
        </Text>
      </View>
    </View>
  );
}

export function MemberEdirOverviewScreen() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const tenant = useTenantStore((state) => state.tenant);
  const userId = useUserStore((state) => state.userData.id);
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const tenantId = tenant?.id ?? "";
  const enabled = tenant?.audience === "MEMBER" && Boolean(tenantId && userId);
  const query = useQuery({
    queryKey: ["edir-member-overview", tenantId, userId],
    queryFn: () =>
      apiRequest<EdirMemberDashboard>(
        `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR`,
      ),
    enabled,
    retry: false,
  });
  const { refetch } = query;
  useFocusEffect(
    useCallback(() => {
      if (enabled) void refetch();
    }, [enabled, refetch]),
  );
  const label = (key: string, values?: Record<string, unknown>) =>
    t(`edir.memberOverview.${key}`, values);
  const dateLabel = (value: string | null | undefined, withTime = false) => {
    if (!value) return "—";
    const date = new Date(
      /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value,
    );
    if (!Number.isFinite(date.getTime())) return "—";
    return new Intl.DateTimeFormat(i18n.language === "am" ? "am-ET" : "en-ET", {
      calendar: "ethiopic",
      dateStyle: "medium",
      ...(withTime ? { timeStyle: "short" as const } : {}),
      timeZone: "Africa/Addis_Ababa",
    }).format(date);
  };
  const openContributions = (tab: "contributions" | "penalty-fees") =>
    router.push({ pathname: "/edir/(tabs)/contribution", params: { tab } });
  const openCases = (eventId?: string | null) =>
    router.push({
      pathname: "/edir/(tabs)/events-support",
      params: {
        showOpenCases: "true",
        ...(eventId ? { focusEvent: eventId } : {}),
      },
    });
  const data = query.data;
  const summary = data ? memberOverviewSummary(data) : null;
  const retry = (
    <Button
      title={t("common.tryAgain")}
      mode={buttonMode.OUTLINE}
      onPress={() => void refetch()}
      loading={query.isFetching}
    />
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={tenant?.name || label("title")}
        showBackIcon={false}
        actions={
          enabled
            ? getWorkspaceHeaderActions({
                selectedTab: "overview",
                color: colors.onPrimary,
                tenantId,
              })
            : []
        }
      />
      {!enabled ? (
        <WorkspaceMessage
          title={label("unavailable")}
          description={label("accessRequired")}
        />
      ) : query.isLoading ? (
        <WorkspaceLoading label={label("loading")} />
      ) : !data || !summary ? (
        <WorkspaceMessage
          title={label("unavailable")}
          description={label("loadError")}
          action={retry}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={query.isRefetching}
              onRefresh={() => void refetch()}
              tintColor={colors.primary}
            />
          }
        >
          <View style={styles.intro}>
            <Text disableTranslation variant="titleLarge" style={styles.bold}>
              {data.memberName || data.personName
                ? label("welcomeMember", {
                    name: data.memberName || data.personName,
                  })
                : label("welcome")}
            </Text>
            <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
              {formatWeekdayDate(new Date().toISOString())}
            </Text>
          </View>
          {query.isError ? (
            <WorkspaceMessage
              title={label("refreshError")}
              description={label("loadError")}
              action={retry}
            />
          ) : null}
          {!summary.financialDataAvailable ? (
            <WorkspaceMessage
              title={label("totalsUnavailable")}
              description={label("totalsUnavailableDescription")}
            />
          ) : null}
          <View style={styles.grid}>
            <Metric
              label={label("activeMemberships")}
              value={String(summary.activeMemberships)}
              hint={label("totalMemberships", {
                count: data.memberships.length,
              })}
              icon={UsersRound}
              tone="blue"
            />
            <Metric
              label={label("householdMembers")}
              value={String(summary.householdMembers)}
              hint={label("householdHint", {
                alive: summary.aliveMembers,
                deceased: summary.deceasedMembers,
              })}
              icon={HeartHandshake}
              tone="violet"
            />
            <Metric
              label={label("unpaidContributions")}
              value={
                summary.financialDataAvailable
                  ? money(summary.outstanding, false)
                  : "—"
              }
              hint={
                summary.financialDataAvailable
                  ? label("unpaidCount", { count: summary.unpaidCount })
                  : label("totalsUnavailable")
              }
              icon={HandCoins}
              tone={summary.unpaidCount ? "amber" : "blue"}
            />
            <Metric
              label={label("unpaidFees")}
              value={
                summary.financialDataAvailable
                  ? money(summary.penaltyBalance, false)
                  : "—"
              }
              hint={
                summary.financialDataAvailable
                  ? label("feeCount", { count: summary.penaltyCount })
                  : label("totalsUnavailable")
              }
              icon={Wallet}
              tone={summary.penaltyCount ? "amber" : "blue"}
            />
          </View>
          <DashboardCard
            title={label("contributionPosition")}
            description={label("contributionDescription")}
            linkLabel={label("viewContributions")}
            onLinkPress={() => openContributions("contributions")}
          >
            {!summary.financialDataAvailable ? (
              <Text>{label("totalsUnavailable")}</Text>
            ) : summary.hasContributions ? (
              <>
                <InfoRow
                  label={label("totalScheduled")}
                  value={money(summary.scheduled, false)}
                />
                <InfoRow
                  label={label("paidToDate")}
                  value={money(summary.paid, false)}
                />
                <InfoRow
                  label={label("unpaidBalance")}
                  value={money(summary.outstanding, false)}
                />
                {summary.nextDueDate ? (
                  <InfoRow
                    label={label("nextDueDate")}
                    value={dateLabel(summary.nextDueDate)}
                  />
                ) : null}
              </>
            ) : (
              <DashboardEmpty
                title={label("noContributions")}
                message={label("noContributionsDescription")}
              />
            )}
          </DashboardCard>
          <DashboardCard
            title={label("openCases")}
            description={label("casesDescription")}
            linkLabel={label("viewCases")}
            onLinkPress={() => openCases()}
          >
            {summary.openCases === 0 ? (
              <DashboardEmpty
                title={label("noCases")}
                message={label("noCasesDescription")}
              />
            ) : !summary.caseDetailsAvailable ? (
              <Text disableTranslation>{label("caseDetailsUnavailable")}</Text>
            ) : (
              summary.cases.map((item) => (
                <Pressable
                  key={item.caseId}
                  accessibilityRole="button"
                  accessibilityLabel={item.subjectName}
                  onPress={() => openCases(item.eventId)}
                  style={[styles.row, { borderColor: colors.outlineVariant }]}
                >
                  <HeartHandshake size={20} color={colors.primary} />
                  <View style={styles.copy}>
                    <Text disableTranslation style={styles.bold}>
                      {item.subjectName}
                    </Text>
                    <Text disableTranslation variant="bodySmall">
                      {item.workspaceName} · {typeLabel(item.benefitType)}
                    </Text>
                    <Text disableTranslation variant="bodySmall">
                      {label("opened", { date: dateLabel(item.openedAt) })}
                    </Text>
                  </View>
                  <ChevronRight size={18} color={colors.onSurfaceVariant} />
                </Pressable>
              ))
            )}
          </DashboardCard>
          <DashboardCard
            title={label("upcomingMeetings")}
            description={label("meetingsDescription")}
          >
            {data.upcomingMeetings.length ? (
              data.upcomingMeetings.map((meeting) => (
                <Pressable
                  key={meeting.meetingId}
                  accessibilityRole="button"
                  accessibilityLabel={meeting.title}
                  onPress={() =>
                    openBottomSheet({
                      title: meeting.title,
                      snapPoints: "auto",
                      scrollableContent: true,
                      containerStyle: { body: { paddingHorizontal: 16 } },
                      children: (
                        <View style={styles.intro}>
                          <InfoRow
                            label={label("organization")}
                            value={meeting.workspaceName}
                          />
                          <InfoRow
                            label={label("meetingType")}
                            value={meetingTypeLabel(meeting.meetingType)}
                          />
                          <InfoRow
                            label={label("scheduledAt")}
                            value={dateLabel(meeting.scheduledAt, true)}
                          />
                          <InfoRow
                            label={label("location")}
                            value={meeting.location || label("locationNotSet")}
                          />
                          <Button
                            title={label("viewMeeting")}
                            mode={buttonMode.OUTLINE}
                            onPress={() => {
                              router.push({
                                pathname: "/edir/meeting/[meetingId]",
                                params: {
                                  meetingId: meeting.meetingId,
                                  workspaceId: meeting.workspaceId,
                                },
                              } as Href);
                            }}
                          />
                        </View>
                      ),
                    })
                  }
                  style={[styles.row, { borderColor: colors.outlineVariant }]}
                >
                  <CalendarDays size={20} color={colors.primary} />
                  <View style={styles.copy}>
                    <Text disableTranslation style={styles.bold}>
                      {meeting.title}
                    </Text>
                    <Text disableTranslation variant="bodySmall">
                      {meeting.workspaceName} ·{" "}
                      {meetingTypeLabel(meeting.meetingType)}
                    </Text>
                    <Text disableTranslation variant="bodySmall">
                      {dateLabel(meeting.scheduledAt, true)}
                    </Text>
                    {meeting.location ? (
                      <Text disableTranslation variant="bodySmall">
                        {meeting.location}
                      </Text>
                    ) : null}
                  </View>
                  <ChevronRight size={18} color={colors.onSurfaceVariant} />
                </Pressable>
              ))
            ) : (
              <DashboardEmpty
                title={label("noMeetings")}
                message={label("noMeetingsDescription")}
              />
            )}
          </DashboardCard>
          {summary.recentFees.length ? (
            <DashboardCard
              title={label("myFees")}
              description={label("feesDescription")}
              linkLabel={label("viewFees")}
              onLinkPress={() => openContributions("penalty-fees")}
            >
              {summary.recentFees.map((item, index) => (
                <View
                  key={`${item.createdAt}-${index}`}
                  style={[styles.fee, { borderColor: colors.outlineVariant }]}
                >
                  <Text disableTranslation style={styles.bold}>
                    {obligationTypeName(item.obligationType ?? "", null)}
                  </Text>
                  <Text disableTranslation variant="bodySmall">
                    {item.workspaceName}
                  </Text>
                  <InfoRow
                    label={label("dueDate")}
                    value={dateLabel(item.dueDate)}
                  />
                  <InfoRow
                    label={label("amount")}
                    value={money(item.amount, false)}
                  />
                  <Text
                    disableTranslation
                    style={{
                      color:
                        Number(item.outstandingAmount) > 0
                          ? colors.error
                          : colors.primary,
                    }}
                  >
                    {label(
                      Number(item.outstandingAmount) > 0 ? "unpaid" : "paid",
                    )}
                  </Text>
                </View>
              ))}
            </DashboardCard>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 16 },
  intro: { gap: 8 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metric: {
    flexBasis: "45%",
    flexGrow: 1,
    minHeight: 92,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    paddingBottom: 6,
    gap: 5,
  },
  metricSummary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  metricCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  bold: { fontFamily: "PlusJakartaSansSemiBold" },
  metricValue: {
    fontSize: scale(16),
    lineHeight: scale(20),
    fontFamily: "PlusJakartaSansBold",
  },
  metricLabel: {
    fontSize: scale(10.5),
    lineHeight: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  metricHint: {
    fontSize: scale(10),
    lineHeight: scale(12),
    textAlign: "left",
  },
  metricHintBadge: {
    alignSelf: "stretch",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
  },
  copy: { flex: 1, gap: 4 },
  fee: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 8 },
});
