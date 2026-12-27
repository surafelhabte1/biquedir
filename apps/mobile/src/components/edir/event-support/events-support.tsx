import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { Text } from "@/src/components/ui/text";
import {
  Card,
  IconTile,
  Pill,
  ProgressBar,
  statusTone,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { apiRequest } from "@/src/services/api";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import { router } from "expo-router";
import { CircleCheck, Frown, HandHeart } from "lucide-react-native";
import { WorkspaceMessage } from "../../equb/workspace-shared";
import {
  formatLabel,
  workspaceBase,
  type EventGroup,
  type SupportCaseRow,
} from "./events-support-model";
import type { EdirData } from "../types";
import {
  MemberReportsList,
  MemberReportsTitle,
} from "./member-reported-member-details";
import { formatDate as formatEthiopianDate } from "../contributions/types";
import { EvidencePreview } from "../contributions/evidence-preview";
import {
  benefitsQueryKey,
  useWorkspaceEdirBenefits,
} from "./events-support-data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { getErrorMessage } from "@/src/utils/error-message";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

const formatAmount = (value?: string | null) =>
  Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

function EventSupportListItem({
  item,
  onPress,
}: {
  item: EventGroup | SupportCaseRow;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const isEvent = item.kind === "EVENT_GROUP";
  const latest = isEvent ? item.events[0] : undefined;
  const subtitle = isEvent
    ? latest
      ? `${new Date(latest.reportedAt).toLocaleDateString()} / ${formatEthiopianDate(latest.reportedAt)}`
      : null
    : tr(en.edir.eventsupport.list.supportType, {
        type: formatLabel(item.benefitType),
        eligibility: formatLabel(item.eligibilityStatus),
      });
  const pillLabel = isEvent
    ? item.eventCount > 1
      ? tr(en.edir.eventsupport.list.eventsCount, { count: item.eventCount })
      : translateKey(en.edir.eventsupport.oneEvent)
    : formatLabel(item.status);
  const pillTone: Tone = isEvent
    ? "neutral"
    : item.status === "OPEN"
      ? "primary"
      : statusTone(item.status);
  const icon = isEvent
    ? Frown
    : item.status === "OPEN"
      ? HandHeart
      : CircleCheck;
  const iconTone: Tone = isEvent
    ? "danger"
    : item.status === "OPEN"
      ? "primary"
      : "success";
  const approvedAmount = !isEvent ? item.approval?.amount : null;
  const approved = Number(approvedAmount ?? 0);
  const paid = !isEvent ? Number(item.paidAmount ?? 0) : 0;

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={i18n.t(translateKey(en.edir.valueValueOpenDetails), {
        value0: item.name,
        value1: subtitle ?? "",
      })}
      style={listStyles.card}
    >
      <View style={listStyles.top}>
        <IconTile icon={icon} tone={iconTone} size={34} />
        <View style={listStyles.copy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[listStyles.name, { color: colors.onSurface }]}
          >
            {`${item.name} · #${item.memberNumber}`}
          </Text>
          {subtitle ? (
            <Text
              disableTranslation
              numberOfLines={2}
              style={[listStyles.sub, { color: colors.onSurfaceVariant }]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {pillLabel ? <Pill label={pillLabel} tone={pillTone} /> : null}
      </View>
      {!isEvent && approvedAmount ? (
        <View style={listStyles.money}>
          <View style={listStyles.amounts}>
            {[
              {
                label: en.edir.eventsupport.list.approved,
                value: approvedAmount,
                color: colors.onSurface,
              },
              {
                label: en.edir.eventsupport.list.paid,
                value: item.paidAmount ?? "0",
                color: toneColors(theme, "success").fg,
              },
              {
                label: en.edir.eventsupport.list.remaining,
                value: item.remainingAmount ?? "0",
                color: toneColors(theme, "danger").fg,
              },
            ].map((amount) => (
              <View key={amount.label} style={listStyles.amount}>
                <Text
                  disableTranslation
                  style={[listStyles.meta, { color: colors.onSurfaceVariant }]}
                >
                  {translateKey(amount.label)}
                </Text>
                <Text
                  disableTranslation
                  style={[listStyles.amountValue, { color: amount.color }]}
                >
                  {formatAmount(amount.value)}
                </Text>
              </View>
            ))}
          </View>
          <ProgressBar
            percent={approved > 0 ? Math.min(100, (paid / approved) * 100) : 0}
          />
        </View>
      ) : null}
    </Card>
  );
}

const listStyles = StyleSheet.create({
  // Joined rows: no gap between items, a hairline divider between rows.
  card: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 10,
    borderWidth: 0,
    borderRadius: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 10 },
  copy: { flex: 1, minWidth: 0 },
  name: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  sub: { fontSize: scale(10.5), lineHeight: scale(15) },
  meta: { fontSize: scale(10) },
  money: { gap: 8 },
  amounts: { flexDirection: "row", gap: 8 },
  amount: { flex: 1, gap: 1 },
  amountValue: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
});

export function EdirEventsSupport({
  data,
  tenantId,
  registerRecordMemberEventAction,
  showOpenCases = false,
  focusEventId,
}: {
  data: EdirData;
  tenantId: string;
  registerRecordMemberEventAction: (onPress?: () => void) => void;
  showOpenCases?: boolean;
  focusEventId?: string;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const queryClient = useQueryClient();
  const workspace = data.workspace;
  const workspaceId = workspace?.workspaceId;
  const benefitsKey = benefitsQueryKey(tenantId, workspaceId ?? "");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const openedFocusRef = useRef<string | null>(null);
  const openFocusedEventRef = useRef<(group: EventGroup) => void>(() => {});
  const query = useWorkspaceEdirBenefits(
    tenantId,
    workspaceId ?? "",
    Boolean(data.actions?.readMembers),
  );
  const benefitData = query.data;

  const eventGroups = useMemo(() => {
    const groups = new Map<string, EventGroup>();
    const events = [...(benefitData?.events ?? [])].sort(
      (a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt),
    );
    for (const event of events) {
      const key = event.membershipId ?? event.eventId;
      const existing = groups.get(key);
      if (existing) {
        existing.events.push(event);
        existing.eventCount += 1;
        continue;
      }
      const memberName = event.memberName || "EDIR member";
      groups.set(key, {
        kind: "EVENT_GROUP",
        id: key,
        name: memberName,
        status: "ONE",
        searchText: `${memberName} ${event.memberNumber} ${event.subjectName} ${event.description ?? ""}`,
        membershipId: event.membershipId,
        memberNumber: event.memberNumber,
        eventCount: 1,
        events: [event],
      });
    }
    return [...groups.values()].map((group) => ({
      ...group,
      status: group.eventCount > 1 ? "MULTIPLE" : "ONE",
      searchText: `${group.name} ${group.memberNumber} ${group.events
        .map((event) => `${event.subjectName} ${event.description ?? ""}`)
        .join(" ")}`,
    }));
  }, [benefitData?.events]);

  const openCases = useMemo(
    () =>
      (benefitData?.cases ?? [])
        .filter((item) => item.status === "OPEN")
        .sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt)),
    [benefitData?.cases],
  );
  const caseRows: SupportCaseRow[] = openCases.map((item) => ({
    ...item,
    kind: "SUPPORT_CASE",
    id: item.caseId,
    name: item.memberName || "EDIR member",
    status: formatLabel(item.status),
    searchText: `${item.memberName ?? ""} ${item.memberNumber} ${item.subjectName} ${item.benefitType}`,
  }));
  const filterOptions = useMemo(() => {
    const options = showOpenCases
      ? []
      : [
          {
            value: "EVENT_COUNT_ONE",
            label: translateKey(en.edir.eventsupport.oneEvent),
          },
          {
            value: "EVENT_COUNT_MULTIPLE",
            label: translateKey(en.edir.eventsupport.multipleEvents),
          },
        ];
    // Support-type filters only apply to the open cases view; the events
    // list shows reports only.
    if (!showOpenCases) return options;
    return [...new Set(openCases.map((item) => item.benefitType))]
      .sort()
      .map((value) => ({
        value: `SUPPORT_${value}`,
        label: formatLabel(value),
      }));
  }, [openCases, showOpenCases]);

  const openReportForm = useCallback(() => {
    if (!workspaceId || !benefitData?.memberships.length) return;
    router.push("/edir/events-support/record");
  }, [benefitData?.memberships.length, workspaceId]);

  useEffect(() => {
    const canRecordEvent =
      data.actions?.updateMembers && benefitData?.memberships.length;
    registerRecordMemberEventAction(
      canRecordEvent ? openReportForm : undefined,
    );
    return () => registerRecordMemberEventAction(undefined);
  }, [
    benefitData?.memberships.length,
    data.actions?.updateMembers,
    openReportForm,
    registerRecordMemberEventAction,
  ]);

  useEffect(() => {
    if (
      !focusEventId ||
      !benefitData ||
      openedFocusRef.current === focusEventId
    )
      return;
    const event = benefitData.events.find(
      (candidate) => candidate.eventId === focusEventId,
    );
    if (!event) return;
    const group = eventGroups.find(
      (candidate) => candidate.id === (event.membershipId ?? event.eventId),
    );
    if (!group) return;
    openedFocusRef.current = focusEventId;
    openFocusedEventRef.current(group);
  }, [benefitData, eventGroups, focusEventId]);

  if (!workspace) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.eventsupport.noEdirWorkspace)}
        description={translateKey(
          en.edir.eventsupport.eventsAndSupportRequireAnEdirWorkspace,
        )}
      />
    );
  }
  if (!data.actions?.readMembers) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.eventsupport.eventsAndSupportUnavailable)}
        description={translateKey(
          en.edir.eventsupport.youDoNotHavePermissionToViewEdirMemberEvents,
        )}
      />
    );
  }
  if (query.isLoading) {
    return (
      <View className="flex-1 items-center justify-center gap-3">
        <ActivityIndicator color={colors.primary} size="large" />
        <Text disableTranslation>
          {translateKey(en.edir.eventsupport.loadingEventsAndSupport)}
        </Text>
      </View>
    );
  }
  if (query.isError && !benefitData) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.eventsupport.eventsAndSupportUnavailable)}
        description={translateKey(
          en.edir.eventsupport
            .weCouldNotLoadEdirEventsAndSupportCheckYourConnectionAndTryAgain,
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
    );
  }

  const showEventDetails = (group: EventGroup) => {
    if (!benefitData) return;
    const membership = benefitData.memberships.find(
      (item) => item.membershipId === group.id,
    );
    // The member themself: former head once headship passed on, else the head.
    const selfUserId =
      membership?.people.find((person) => person.relationship === "FORMER_HEAD")
        ?.userId ??
      membership?.people.find(
        (person) => person.relationship === "HEAD_OF_HOUSEHOLD",
      )?.userId;
    const onlyEvent = group.events.length === 1 ? group.events[0] : undefined;
    if (onlyEvent && selfUserId && onlyEvent.subjectUserId === selfUserId) {
      router.push({
        pathname: "/edir/events-support/report/[eventId]",
        params: { eventId: onlyEvent.eventId },
      });
      return;
    }
    openBottomSheet({
      title: (
        <MemberReportsTitle
          name={group.name || membership?.memberName || ""}
          subtitle={tr(en.edir.eventsupport.list.familyEventsCount, {
            count: group.eventCount,
          })}
        />
      ),
      children: (
        <MemberReportsList
          tenantId={tenantId}
          membershipId={group.id}
          events={benefitData.events}
          memberships={benefitData.memberships}
          onOpenReport={closeBottomSheet}
        />
      ),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
      containerStyle: {
        header: { paddingHorizontal: 0 },
        body: { paddingHorizontal: 16 },
      },
    });
  };
  openFocusedEventRef.current = showEventDetails;

  const showCaseDetails = (item: SupportCaseRow) => {
    const event = benefitData?.events.find(
      (candidate) => candidate.eventId === item.eventId,
    );
    const group = eventGroups.find(
      (candidate) => candidate.id === (event?.membershipId ?? event?.eventId),
    );
    if (group) {
      showEventDetails(group);
      return;
    }
    openBottomSheet({
      title: (
        <Text disableTranslation className="text-base">
          {item.name}
        </Text>
      ),
      children: (
        <View className="gap-2 pb-4">
          <Text disableTranslation>
            {translateKey(en.edir.memberstsx.member)}
            {item.memberNumber}
          </Text>
          <Text disableTranslation>
            {translateKey(en.edir.eventsupport.personAffected)}{" "}
            {item.subjectName}
          </Text>
          <Text disableTranslation>
            {translateKey(en.edir.eventsupport.supportType)}{" "}
            {formatLabel(item.benefitType)}
          </Text>
          <Text disableTranslation>
            {translateKey(en.edir.eventsupport.status)}{" "}
            {formatLabel(item.status)}
          </Text>
          <Text disableTranslation>
            {translateKey(en.edir.eventsupport.eligibility)}{" "}
            {formatLabel(item.eligibilityStatus)}
          </Text>
          <Text disableTranslation>
            {translateKey(en.edir.eventsupport.opened)}{" "}
            {new Date(item.openedAt).toLocaleString()}
          </Text>
          {item.approval?.amount ? (
            <Text disableTranslation>
              {translateKey(en.edir.eventsupport.approved)}{" "}
              {item.approval.amount} {item.approval.currency}{" "}
              {translateKey(en.edir.eventsupport.paid)} {item.paidAmount ?? "0"}{" "}
              {translateKey(en.edir.eventsupport.remaining)}{" "}
              {item.remainingAmount ?? "-"}
            </Text>
          ) : null}
          {item.fulfillments.map((fulfillment, index) => (
            <View key={`${item.caseId}-${index}`} className="gap-1">
              <Text disableTranslation className="text-xs">
                {fulfillment.paymentMethod
                  ? formatLabel(fulfillment.paymentMethod)
                  : formatLabel(fulfillment.type)}
                : {fulfillment.amount ?? "-"} {fulfillment.currency}
                {fulfillment.date
                  ? ` · ${new Date(fulfillment.date).toLocaleDateString()}`
                  : ""}
              </Text>
              {fulfillment.reference ? (
                <Text disableTranslation className="text-xs">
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
      snapPoints: ["50%"],
    });
  };

  return (
    <View className="flex-1">
      <SearchableFilterListScreen<EventGroup | SupportCaseRow>
        collapsible={false}
        compactToolbar
        hideCountSummary
        itemGap={0}
        items={showOpenCases ? caseRows : eventGroups}
        totalCount={showOpenCases ? openCases.length : eventGroups.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(nextPageSize) => {
          setPageSize(nextPageSize);
          setPage(1);
        }}
        defaultPageSize={10}
        clientSidePagination
        title={
          showOpenCases
            ? translateKey(en.edir.eventsupport.openBenefitCases)
            : translateKey(en.edir.eventsupport.edirEventsAndSupport)
        }
        itemLabel={
          showOpenCases
            ? translateKey(en.edir.eventsupport.openBenefitCases)
            : translateKey(en.edir.eventsupport.eventsAndSupportCases)
        }
        pageSizeLabel={translateKey(en.edir.eventsupport.recordsPerPage)}
        searchPlaceholder={translateKey(
          en.edir.eventsupport.searchMembersOrPeopleAffected,
        )}
        searchAccessibilityLabel={translateKey(
          en.edir.eventsupport.searchEdirEventsAndSupportCases,
        )}
        filterLabel={
          showOpenCases
            ? translateKey(en.edir.eventsupport.eventAndSupportType)
            : translateKey(en.edir.eventsupport.list.reportFilter)
        }
        filterSheetTitle={
          showOpenCases
            ? translateKey(en.edir.eventsupport.filterEventsAndSupport)
            : translateKey(en.edir.eventsupport.list.filterReports)
        }
        filterOptions={filterOptions}
        allFilterLabel={
          showOpenCases
            ? translateKey(en.edir.eventsupport.allEventsAndSupportTypes)
            : translateKey(en.edir.eventsupport.list.allReports)
        }
        matchesFilter={(item, value) => {
          if (item.kind === "SUPPORT_CASE") {
            return value === `SUPPORT_${item.benefitType}`;
          }
          if (value === "EVENT_PENDING_REVIEW") {
            return item.events.some(
              (event) => event.status === "PENDING_REVIEW",
            );
          }
          if (value === "EVENT_COUNT_MULTIPLE") return item.eventCount > 1;
          return value === "EVENT_COUNT_ONE" && item.eventCount === 1;
        }}
        searchTextForItem={(item) => item.searchText ?? ""}
        renderItem={(item) => (
          <EventSupportListItem
            item={item}
            onPress={() =>
              item.kind === "EVENT_GROUP"
                ? showEventDetails(item)
                : showCaseDetails(item)
            }
          />
        )}
        emptyTitle={translateKey(en.edir.eventsupport.noEventsOrSupportCases)}
        emptyMessage={translateKey(
          en.edir.eventsupport.memberEventsAndOpenSupportCasesWillAppearHere,
        )}
        noResultsMessage={translateKey(
          en.edir.eventsupport.noEventsOrSupportCasesMatchTheseFilters,
        )}
        loading={query.isFetching && !benefitData}
        refreshing={query.isFetching}
        onRefresh={() => void query.refetch()}
        error={
          query.isError && benefitData
            ? getErrorMessage(
                query.error,
                translateKey(
                  en.edir.eventsupport
                    .weCouldNotLoadEdirEventsAndSupportCheckYourConnectionAndTryAgain,
                ),
              )
            : undefined
        }
        onRetry={() => void query.refetch()}
      />
    </View>
  );
}
