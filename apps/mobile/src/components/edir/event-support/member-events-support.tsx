import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { Index as Header } from "@/src/components/common/header";
import { NotificationBellIcon } from "@/src/components/common/notification-center";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import {
  IconTile,
  Pill,
  ProgressBar,
  type Tone,
} from "@/src/components/ui/design-kit";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useTenantStore } from "@/src/store/tenant.store";
import { router } from "expo-router";
import {
  Frown,
  HeartHandshake,
  Hourglass,
  Plus,
  type LucideIcon,
} from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { useMemberEdirBenefits } from "./events-support-data";
import {
  type DeathEvent,
  type SupportCaseRow,
  formatLabel,
} from "./events-support-model";
import { EvidencePreview } from "../contributions/evidence-preview";
import {
  Fab,
  SearchBox,
  SegmentTabs,
  mediumDate,
  monthDay,
} from "../meeting/meeting-ui";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { getErrorMessage } from "@/src/utils/error-message";
import i18n from "@/i18n";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

/** "5,000" or "1,250.5" */
const amount = (value?: string | number | null) => {
  const number = Number(value);
  return (Number.isFinite(number) ? number : 0).toLocaleString("en", {
    maximumFractionDigits: 2,
  });
};

function eventVisual(status: string): { icon: LucideIcon; tone: Tone } {
  if (status === "PENDING_REVIEW") return { icon: Hourglass, tone: "warning" };
  if (status === "REJECTED" || status === "CANCELLED" || status === "REMOVED")
    return { icon: Frown, tone: "neutral" };
  return { icon: Frown, tone: "primary" };
}

function statusTone(status: string): Tone {
  if (status === "PENDING_REVIEW" || status === "PENDING") return "warning";
  if (["REJECTED", "CANCELLED", "REMOVED", "DENIED"].includes(status))
    return "danger";
  if (["CONFIRMED", "VERIFIED", "APPROVED", "PAID", "CLOSED"].includes(status))
    return "success";
  return "primary";
}

/** Rounded white card used for every row on this screen. */
function RowCard({
  onPress,
  label,
  children,
}: {
  onPress: () => void;
  label: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: colors.surfaceVariant }}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      {children}
    </Pressable>
  );
}

function RowHead({
  icon,
  tone,
  title,
  subtitle,
  status,
  statusTone: pillTone,
}: {
  icon: LucideIcon;
  tone: Tone;
  title: string;
  subtitle: string;
  status: string;
  statusTone: Tone;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.head}>
      <IconTile icon={icon} tone={tone} size={36} />
      <View style={styles.headCopy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.title, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
        >
          {subtitle}
        </Text>
      </View>
      <View style={styles.trailing}>
        <Pill label={status} tone={pillTone} />
      </View>
    </View>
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

function MemberEventRow({
  event,
  relationship,
  onPress,
}: {
  event: DeathEvent;
  relationship?: string;
  onPress: () => void;
}) {
  const visual = eventVisual(event.status);
  const pending = event.status === "PENDING_REVIEW";
  const title = relationship
    ? `${event.subjectName} · ${formatLabel(relationship)}`
    : event.subjectName;
  return (
    <RowCard onPress={onPress} label={`${title}, ${formatLabel(event.status)}`}>
      <RowHead
        icon={visual.icon}
        tone={visual.tone}
        title={title}
        subtitle={
          pending
            ? tr(en.edir.eventsupport.reportWaitingForReview)
            : tr(en.edir.eventsupport.latestReportOn, {
                date: mediumDate(event.reportedAt),
              })
        }
        status={formatLabel(event.status)}
        statusTone={statusTone(event.status)}
      />
    </RowCard>
  );
}

function MemberSupportCaseRow({
  item,
  onPress,
}: {
  item: SupportCaseRow;
  onPress: () => void;
}) {
  const { colors, dark } = useTheme();
  const approved = Number(item.approval?.amount ?? 0) || 0;
  const paid =
    item.paidAmount !== undefined
      ? Number(item.paidAmount) || 0
      : item.fulfillments.reduce(
          (sum, row) => sum + (Number(row.amount) || 0),
          0,
        );
  const remaining =
    item.remainingAmount !== undefined
      ? Number(item.remainingAmount) || 0
      : Math.max(approved - paid, 0);
  const reference = item.fulfillments.find((row) => row.reference)?.reference;
  const decision = item.approval?.decision ?? item.status;
  return (
    <RowCard
      onPress={onPress}
      label={`${formatLabel(item.benefitType)}, ${item.subjectName}`}
    >
      <RowHead
        icon={HeartHandshake}
        tone="danger"
        title={formatLabel(item.benefitType)}
        subtitle={tr(en.edir.eventsupport.personAffected, {
          name: item.subjectName,
        })}
        status={formatLabel(decision)}
        statusTone={statusTone(decision)}
      />
      {approved > 0 ? (
        <>
          <View style={styles.figures}>
            <Figure
              label={tr(en.edir.eventsupport.approvedAmount)}
              value={amount(approved)}
              color={colors.onSurface}
            />
            <Figure
              label={tr(en.edir.eventsupport.paidAmount)}
              value={amount(paid)}
              color={dark ? "#81C995" : "#1E7A3C"}
            />
            <Figure
              label={tr(en.edir.eventsupport.remainingAmount)}
              value={amount(remaining)}
              color={remaining > 0 ? colors.error : colors.onSurface}
            />
          </View>
          <ProgressBar percent={(paid / approved) * 100} />
        </>
      ) : null}
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.meta, { color: colors.onSurfaceVariant }]}
      >
        {reference
          ? tr(en.edir.eventsupport.referenceOpened, {
              reference,
              date: monthDay(item.openedAt),
            })
          : tr(en.edir.eventsupport.openedOn, {
              date: mediumDate(item.openedAt),
            })}
      </Text>
    </RowCard>
  );
}

export function MemberEdirEventsSupport({
  tenantId,
  focusEventId,
  showOpenCases = false,
}: {
  tenantId: string;
  focusEventId?: string;
  showOpenCases?: boolean;
}) {
  const { colors } = useTheme();
  const tenant = useTenantStore((state) => state.tenant);
  const isMember = tenant?.audience === "MEMBER";
  const query = useMemberEdirBenefits(tenantId, isMember);
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [tab, setTab] = useState<"cases" | "events" | null>(
    showOpenCases ? "cases" : null,
  );
  const [search, setSearch] = useState("");
  const openedFocusRef = useRef<string | null>(null);
  const openFocusedEventRef = useRef<(event: DeathEvent) => void>(() => {});
  const data = query.data;

  const openCases = useMemo(
    () =>
      (data?.cases ?? [])
        .filter((item) => item.status === "OPEN")
        .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt)),
    [data?.cases],
  );
  const caseRows: SupportCaseRow[] = openCases.map((item) => ({
    ...item,
    kind: "SUPPORT_CASE",
    id: item.caseId,
    name: item.memberName || "EDIR member",
    status: formatLabel(item.status),
    searchText: `${item.memberName ?? ""} ${item.memberNumber} ${item.subjectName} ${item.benefitType}`,
  }));
  const relationshipByUser = useMemo(() => {
    const map = new Map<string, string>();
    for (const membership of data?.memberships ?? [])
      for (const person of membership.people)
        map.set(person.userId, person.relationship);
    return map;
  }, [data?.memberships]);
  const events = useMemo(
    () =>
      [...(data?.events ?? [])].sort(
        (a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt),
      ),
    [data?.events],
  );
  const activeTab = tab ?? (caseRows.length ? "cases" : "events");
  const term = search.trim().toLocaleLowerCase();
  const visibleCases = term
    ? caseRows.filter((row) =>
        (row.searchText ?? "").toLocaleLowerCase().includes(term),
      )
    : caseRows;
  const visibleEvents = term
    ? events.filter((event) =>
        `${event.subjectName} ${event.memberName ?? ""} ${event.memberNumber} ${event.description ?? ""}`
          .toLocaleLowerCase()
          .includes(term),
      )
    : events;

  const reportableMemberships = (data?.memberships ?? []).filter(
    (membership) => membership.canReport !== false,
  );
  const openReportForm = () => {
    if (!reportableMemberships.length) return;
    router.push("/edir/events-support/report");
  };

  const openReport = (event: DeathEvent) => {
    router.push({
      pathname: "/edir/events-support/report/[eventId]",
      params: {
        eventId: event.eventId,
        ...(event.membershipId ? { membershipId: event.membershipId } : {}),
        tenantId,
      },
    });
  };
  const openCaseDetails = (item: SupportCaseRow) => {
    const event = data?.events.find(
      (candidate) => candidate.eventId === item.eventId,
    );
    if (event) {
      openReport(event);
      return;
    }

    openBottomSheet({
      title: (
        <Text disableTranslation className="text-base">
          {item.name}
        </Text>
      ),
      children: (
        <View className="gap-3 px-1 pb-4">
          <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
            #{item.memberNumber} · {item.subjectName}
          </Text>
          <Text disableTranslation style={{ color: colors.onSurface }}>
            {formatLabel(item.benefitType)} · {formatLabel(item.status)}
          </Text>
          {item.approval?.amount ? (
            <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
              {item.approval.amount} {item.approval.currency} ·{" "}
              {formatLabel(item.approval.decision)}
            </Text>
          ) : null}
          {item.approval?.note ? (
            <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
              {item.approval.note}
            </Text>
          ) : null}
          {item.fulfillments.map((fulfillment, index) => (
            <View
              key={`${item.caseId}-${index}`}
              className="gap-1 rounded-xl p-3"
              style={{ backgroundColor: colors.surfaceVariant }}
            >
              <Text disableTranslation style={{ color: colors.onSurface }}>
                {formatLabel(fulfillment.paymentMethod ?? fulfillment.type)} ·{" "}
                {fulfillment.amount ?? "-"} {fulfillment.currency}
              </Text>
              {fulfillment.date ? (
                <Text
                  disableTranslation
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {new Date(fulfillment.date).toLocaleDateString()}
                </Text>
              ) : null}
              {fulfillment.reference ? (
                <Text
                  disableTranslation
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {translateKey(en.edir.eventsupport.reference)}:{" "}
                  {fulfillment.reference}
                </Text>
              ) : null}
              {fulfillment.evidence ? (
                <EvidencePreview
                  tenantId={tenantId}
                  fileId={fulfillment.evidence.fileId}
                  filename={fulfillment.evidence.filename}
                />
              ) : null}
            </View>
          ))}
        </View>
      ),
      snapPoints: ["55%"],
    });
  };
  openFocusedEventRef.current = openReport;

  useEffect(() => {
    if (!focusEventId || !data || openedFocusRef.current === focusEventId)
      return;
    const event = data.events.find(
      (candidate) => candidate.eventId === focusEventId,
    );
    if (!event) return;
    openedFocusRef.current = focusEventId;
    openFocusedEventRef.current(event);
  }, [data, focusEventId]);

  if (!isMember) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.eventsupport.eventsAndSupportUnavailable)}
        description={translateKey(
          en.edir.eventsupport.memberPortalEventsSupportAccessRequired,
        )}
      />
    );
  }

  if (query.isLoading) {
    return (
      <View className="flex-1">
        <Header
          title={translateKey(en.edir.eventsupport.eventsAndSupport)}
          showBackIcon={false}
          workspace={{ name: tenant?.name ?? "EDIR" }}
        />
        <WorkspaceLoading
          label={translateKey(en.edir.eventsupport.loadingEventsAndSupport)}
        />
      </View>
    );
  }

  if (query.isError && !data) {
    return (
      <View className="flex-1">
        <Header
          title={translateKey(en.edir.eventsupport.eventsAndSupport)}
          showBackIcon={false}
          workspace={{ name: tenant?.name ?? "EDIR" }}
        />
        <WorkspaceMessage
          title={translateKey(en.edir.eventsupport.eventsAndSupportUnavailable)}
          description={getErrorMessage(
            query.error,
            translateKey(
              en.edir.eventsupport
                .weCouldNotLoadEdirEventsAndSupportCheckYourConnectionAndTryAgain,
            ),
          )}
          action={
            <Button
              title={translateKey(en.common.tryAgain)}
              onPress={() => void query.refetch()}
              loading={query.isFetching}
              mode={buttonMode.OUTLINE}
              tranparent
              textColor={colors.primary}
            />
          }
        />
      </View>
    );
  }

  const empty = (title: string) => (
    <View style={styles.empty}>
      <Text
        disableTranslation
        style={[styles.emptyText, { color: colors.onSurfaceVariant }]}
      >
        {term
          ? tr(en.edir.eventsupport.noEventsOrSupportCasesMatchTheseFilters)
          : title}
      </Text>
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Header
        title={translateKey(en.edir.eventsupport.eventsAndSupport)}
        showBackIcon={false}
        workspace={{ name: tenant?.name ?? "EDIR" }}
        actions={[
          {
            icon: (
              <NotificationBellIcon
                tenantId={tenantId}
                color={colors.onPrimary}
              />
            ),
            onPress: () => router.push("/notifications"),
            animated: false,
            accessibilityLabel: translateKey(en.notifications.title),
          },
        ]}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <SegmentTabs
          value={activeTab}
          onChange={setTab}
          options={[
            {
              value: "cases",
              label: tr(en.edir.eventsupport.openCasesTab, {
                count: caseRows.length,
              }),
            },
            {
              value: "events",
              label: tr(en.edir.eventsupport.myEventsTab, {
                count: events.length,
              }),
            },
          ]}
        />
        <SearchBox
          value={search}
          onChangeText={setSearch}
          placeholder={tr(en.edir.eventsupport.searchMembersOrPeopleAffected)}
        />
        {query.isError && data ? (
          <WorkspaceMessage
            title={translateKey(
              en.edir.eventsupport.eventsAndSupportUnavailable,
            )}
            description={getErrorMessage(
              query.error,
              tr(
                en.edir.eventsupport
                  .weCouldNotLoadEdirEventsAndSupportCheckYourConnectionAndTryAgain,
              ),
            )}
          />
        ) : null}
        {activeTab === "cases"
          ? visibleCases.length
            ? visibleCases.map((item) => (
                <MemberSupportCaseRow
                  key={item.caseId}
                  item={item}
                  onPress={() => openCaseDetails(item)}
                />
              ))
            : empty(tr(en.edir.eventsupport.noOpenBenefitCases))
          : visibleEvents.length
            ? visibleEvents.map((event) => (
                <MemberEventRow
                  key={event.eventId}
                  event={event}
                  relationship={relationshipByUser.get(event.subjectUserId)}
                  onPress={() => openReport(event)}
                />
              ))
            : empty(tr(en.edir.eventsupport.noEventsYet))}
      </ScrollView>
      {reportableMemberships.length ? (
        <Fab
          icon={Plus}
          label={tr(en.edir.eventsupport.reportADeath)}
          onPress={openReportForm}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 12, paddingBottom: 96, gap: 8 },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    overflow: "hidden",
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  headCopy: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  subtitle: { fontSize: scale(10.5), lineHeight: scale(14) },
  trailing: { marginLeft: "auto", alignSelf: "center" },
  figures: { flexDirection: "row", gap: 8 },
  figure: { flex: 1, minWidth: 0, gap: 1 },
  figureLabel: { fontSize: scale(10) },
  figureValue: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  meta: { fontSize: scale(10.5) },
  empty: { paddingVertical: 32, alignItems: "center" },
  emptyText: { fontSize: scale(11.5), textAlign: "center" },
});
