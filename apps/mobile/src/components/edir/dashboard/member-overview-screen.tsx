import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { router, useFocusEffect, type Href } from "expo-router";
import { useCallback, type ReactNode } from "react";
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
  Ambulance,
  Banknote,
  CalendarDays,
  CalendarX2,
  ChevronRight,
  Gavel,
  HandHeart,
  IdCard,
  MapPin,
  PartyPopper,
  Receipt,
  UsersRound,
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
import {
  HeroBand,
  HeroOverlap,
  IconTile,
  Pill,
  ProgressBar,
  type Tone,
  useToneColors as useKitTone,
} from "@/src/components/ui/design-kit";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { useUserStore } from "@/src/store/auth.store";
import { useTenantStore } from "@/src/store/tenant.store";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { DashboardEmpty } from "./dashboard-card";
import { obligationTypeName } from "../contributions/types";
import { meetingTypeLabel } from "../meeting/meeting-labels";
import { DateBadge, monthDay, shortWeekdayTime } from "../meeting/meeting-ui";
import { memberOverviewSummary } from "./member-overview-model";

/** "3,900" or "1,250.5": whole birr without trailing zeros. */
const amount = (value?: string | number | null) => {
  const number = Number(value);
  return (Number.isFinite(number) ? number : 0).toLocaleString("en", {
    maximumFractionDigits: 2,
  });
};

/** "Mon, Jan 5, 2027" */
const weekdayDate = (value: string) => {
  const date = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00` : value,
  );
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

/** Icon and colour for a one-time fee, by its obligation type. */
function feeVisual(type?: string): { icon: LucideIcon; tone: Tone } {
  switch (type) {
    case "PENALTY":
      return { icon: CalendarX2, tone: "warning" };
    case "ACCIDENT":
      return { icon: Ambulance, tone: "danger" };
    case "DONATION":
      return { icon: HandHeart, tone: "success" };
    case "EVENT":
      return { icon: PartyPopper, tone: "primary" };
    default:
      return { icon: Receipt, tone: "neutral" };
  }
}

/** Custom fee types store "Name: details" in the reason; otherwise the type name. */
function feeTitle(type?: string, reason?: string | null) {
  const custom = reason?.match(/^([^:]{1,60}):\s/)?.[1]?.trim();
  return custom || obligationTypeName(type ?? "", null);
}

function feeStatus(item: { status: string; outstandingAmount: string }): {
  key: "paid" | "overdue" | "due";
  tone: Tone;
} {
  if (Number(item.outstandingAmount) <= 0 || item.status === "PAID")
    return { key: "paid", tone: "success" };
  if (item.status === "OVERDUE") return { key: "overdue", tone: "danger" };
  return { key: "due", tone: "warning" };
}

function Metric({
  label,
  value,
  icon,
  tone,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  tone: Tone;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${value}`}
      style={[
        styles.metric,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <IconTile icon={icon} tone={tone} size={30} />
      <View style={styles.metricCopy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.metricValue, { color: colors.onSurface }]}
        >
          {value}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.metricLabel, { color: colors.onSurfaceVariant }]}
        >
          {label}
        </Text>
      </View>
    </View>
  );
}

/** White rounded section: title, rows, then a "View …" link. */
function Section({
  title,
  description,
  linkLabel,
  onLinkPress,
  children,
}: {
  title: string;
  description?: string;
  linkLabel?: string;
  onLinkPress?: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.section,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.sectionHead}>
        <Text
          disableTranslation
          style={[styles.sectionTitle, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        {description ? (
          <Text
            disableTranslation
            style={[
              styles.sectionDescription,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {description}
          </Text>
        ) : null}
      </View>
      {children}
      {linkLabel && onLinkPress ? (
        <Pressable
          accessibilityRole="link"
          onPress={onLinkPress}
          hitSlop={6}
          style={styles.link}
        >
          <Text
            disableTranslation
            style={[styles.linkText, { color: colors.primary }]}
          >
            {linkLabel}
          </Text>
          <ChevronRight size={14} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Icon tile, two lines of text and a trailing status pill. */
function ItemRow({
  leading,
  title,
  subtitle,
  extra,
  trailing,
  divider,
  onPress,
}: {
  leading: ReactNode;
  title: string;
  subtitle: string;
  extra?: ReactNode;
  trailing?: ReactNode;
  divider?: boolean;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={title}
      disabled={!onPress}
      onPress={onPress}
      android_ripple={onPress ? { color: colors.surfaceVariant } : undefined}
      style={[
        styles.item,
        divider
          ? {
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.outlineVariant,
            }
          : null,
      ]}
    >
      {leading}
      <View style={styles.itemCopy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.itemTitle, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.itemSubtitle, { color: colors.onSurfaceVariant }]}
        >
          {subtitle}
        </Text>
        {extra}
      </View>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </Pressable>
  );
}

function Figure({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.figure}>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.figureLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.figureValue, { color }]}
      >
        {value}
      </Text>
    </View>
  );
}

export function MemberEdirOverviewScreen() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const tenant = useTenantStore((state) => state.tenant);
  const userId = useUserStore((state) => state.userData.id);
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const success = useKitTone("success").fg;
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
  const openMeeting = (
    meeting: EdirMemberDashboard["upcomingMeetings"][number],
  ) =>
    openBottomSheet({
      title: meeting.title,
      snapPoints: "auto",
      scrollableContent: true,
      containerStyle: { body: { paddingHorizontal: 16 } },
      children: (
        <View style={styles.sheet}>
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
  const name = data?.memberName || data?.personName;
  const paidPercent =
    summary && summary.scheduled > 0
      ? (summary.paid / summary.scheduled) * 100
      : 0;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={tenant?.name || label("title")}
        showBackIcon={false}
        workspace={{ name: tenant?.name || label("title") }}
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
          <HeroBand>
            <Text
              disableTranslation
              style={[styles.welcome, { color: colors.onPrimary }]}
            >
              {name ? label("welcomeComma") : label("welcome")}
            </Text>
            {name ? (
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.name, { color: colors.onPrimary }]}
              >
                {name}
              </Text>
            ) : null}
          </HeroBand>
          <HeroOverlap style={styles.body}>
            <View style={styles.grid}>
              <Metric
                label={label("activeMemberships")}
                value={String(summary.activeMemberships)}
                icon={IdCard}
                tone="primary"
              />
              <Metric
                label={label("householdMembers")}
                value={String(summary.householdMembers)}
                icon={UsersRound}
                tone="success"
              />
              <Metric
                label={label("unpaidContributions")}
                value={
                  summary.financialDataAvailable
                    ? String(summary.unpaidCount)
                    : "—"
                }
                icon={Banknote}
                tone="danger"
              />
              <Metric
                label={label("unpaidFees")}
                value={
                  summary.financialDataAvailable
                    ? String(summary.penaltyCount)
                    : "—"
                }
                icon={Gavel}
                tone="warning"
              />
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

            <Section
              title={label("contributionPosition")}
              linkLabel={label("viewContributions")}
              onLinkPress={() => openContributions("contributions")}
            >
              {!summary.financialDataAvailable ? (
                <Text disableTranslation>{label("totalsUnavailable")}</Text>
              ) : summary.hasContributions ? (
                <View style={styles.position}>
                  <View style={styles.figures}>
                    <Figure
                      label={label("totalScheduled")}
                      value={amount(summary.scheduled)}
                      color={colors.onSurface}
                    />
                    <Figure
                      label={label("paidToDate")}
                      value={amount(summary.paid)}
                      color={success}
                    />
                    <Figure
                      label={label("unpaidBalance")}
                      value={amount(summary.outstanding)}
                      color={
                        summary.outstanding > 0
                          ? colors.error
                          : colors.onSurface
                      }
                    />
                  </View>
                  <ProgressBar percent={paidPercent} />
                  {summary.nextDueDate || summary.outstanding > 0 ? (
                    <View
                      style={[
                        styles.due,
                        { backgroundColor: colors.surfaceVariant },
                      ]}
                    >
                      <View
                        style={[
                          styles.dueIcon,
                          { backgroundColor: colors.surface },
                        ]}
                      >
                        <CalendarDays size={16} color={colors.primary} />
                      </View>
                      <View style={styles.itemCopy}>
                        <Text
                          disableTranslation
                          style={[
                            styles.dueLabel,
                            { color: colors.onSurfaceVariant },
                          ]}
                        >
                          {label("nextDueDate")}
                        </Text>
                        <Text
                          disableTranslation
                          numberOfLines={1}
                          style={[styles.dueValue, { color: colors.onSurface }]}
                        >
                          {summary.nextDueDate
                            ? weekdayDate(summary.nextDueDate)
                            : "—"}
                        </Text>
                      </View>
                      {summary.outstanding > 0 ? (
                        <Button
                          title={label("pay")}
                          mode={buttonMode.CONTAINED}
                          onPress={() => openContributions("contributions")}
                          contentStyle={styles.payContent}
                          labelStyle={styles.payLabel}
                        />
                      ) : null}
                    </View>
                  ) : null}
                </View>
              ) : (
                <DashboardEmpty
                  title={label("noContributions")}
                  message={label("noContributionsDescription")}
                />
              )}
            </Section>

            <Section title={label("upcomingMeetings")}>
              {data.upcomingMeetings.length ? (
                data.upcomingMeetings.map((meeting, index) => (
                  <ItemRow
                    key={meeting.meetingId}
                    divider={index > 0}
                    onPress={() => openMeeting(meeting)}
                    leading={
                      <DateBadge value={meeting.scheduledAt} variant="solid" />
                    }
                    title={meeting.title}
                    subtitle={`${meetingTypeLabel(meeting.meetingType)} · ${shortWeekdayTime(meeting.scheduledAt)}`}
                    extra={
                      meeting.location ? (
                        <View style={styles.location}>
                          <MapPin size={12} color={colors.onSurfaceVariant} />
                          <Text
                            disableTranslation
                            numberOfLines={1}
                            style={[
                              styles.itemSubtitle,
                              { color: colors.onSurfaceVariant, flex: 1 },
                            ]}
                          >
                            {meeting.location}
                          </Text>
                        </View>
                      ) : null
                    }
                  />
                ))
              ) : (
                <DashboardEmpty
                  title={label("noMeetings")}
                  message={label("noMeetingsDescription")}
                />
              )}
            </Section>

            {summary.recentFees.length ? (
              <Section
                title={label("myFees")}
                description={label("feesDescription")}
                linkLabel={label("viewFees")}
                onLinkPress={() => openContributions("penalty-fees")}
              >
                {summary.recentFees.map((item, index) => {
                  const visual = feeVisual(item.obligationType);
                  const status = feeStatus(item);
                  return (
                    <ItemRow
                      key={`${item.createdAt}-${index}`}
                      divider={index > 0}
                      leading={
                        <IconTile
                          icon={visual.icon}
                          tone={visual.tone}
                          size={32}
                        />
                      }
                      title={feeTitle(item.obligationType, item.reason)}
                      subtitle={label("dueAmount", {
                        date: item.dueDate ? monthDay(item.dueDate) : "—",
                        amount: amount(item.amount),
                      })}
                      trailing={
                        <Pill label={label(status.key)} tone={status.tone} />
                      }
                    />
                  );
                })}
                <View
                  style={[
                    styles.divider,
                    { backgroundColor: colors.outlineVariant },
                  ]}
                />
              </Section>
            ) : null}
          </HeroOverlap>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: 24 },
  body: { paddingHorizontal: 12, gap: 8 },
  sheet: { gap: 8 },
  welcome: { fontSize: scale(11.5), opacity: 0.85 },
  name: {
    fontSize: scale(19),
    fontFamily: "PlusJakartaSansBold",
    marginTop: 2,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metric: {
    flexBasis: "45%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  metricCopy: { flex: 1, minWidth: 0 },
  metricValue: {
    fontSize: scale(14),
    lineHeight: scale(18),
    fontFamily: "PlusJakartaSansBold",
  },
  metricLabel: { fontSize: scale(9.5), lineHeight: scale(12) },
  section: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingTop: 11,
    paddingBottom: 10,
    gap: 6,
  },
  sectionTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    alignSelf: "flex-start",
  },
  linkText: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  position: { gap: 8 },
  figures: { flexDirection: "row", gap: 8 },
  figure: { flex: 1, minWidth: 0, gap: 2 },
  figureLabel: { fontSize: scale(9.5) },
  figureValue: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  due: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    padding: 8,
  },
  dueIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  dueLabel: { fontSize: scale(9.5) },
  dueValue: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansBold" },
  payContent: { height: 32, paddingHorizontal: 2 },
  payLabel: { fontSize: scale(11) },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },
  itemCopy: { flex: 1, minWidth: 0, gap: 1 },
  itemTitle: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  itemSubtitle: { fontSize: scale(10), lineHeight: scale(14) },
  divider: { height: StyleSheet.hairlineWidth },
  trailing: {
    marginLeft: "auto",
    alignSelf: "center",
    alignItems: "flex-end",
  },
  sectionHead: { gap: 2 },
  sectionDescription: { fontSize: scale(10.5), lineHeight: scale(14) },
  location: { flexDirection: "row", alignItems: "center", gap: 4 },
});
