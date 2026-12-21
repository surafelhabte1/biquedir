import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import {
  WorkspaceLoading,
  WorkspaceMessage,
} from "@/src/components/common/workspace-components";
import { Index as Header } from "@/src/components/common/header";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useTenantStore } from "@/src/store/tenant.store";
import { router } from "expo-router";
import { apiRequest } from "@/src/services/api";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarDays, PlusCircle } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { EventDetails, EventDetailsHeader } from "./events-support-details";
import { ReportEventForm } from "./report-event-form";
import {
  memberBenefitsQueryKey,
  useMemberEdirBenefits,
} from "./events-support-data";
import {
  type EventGroup,
  type SupportCaseRow,
  formatLabel,
} from "./events-support-model";
import { EvidencePreview } from "../contributions/evidence-preview";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { getErrorMessage } from "@/src/utils/error-message";
import i18n from "@/i18n";

function MemberEventRow({
  group,
  onPress,
}: {
  group: EventGroup;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const latest = group.events[0];
  if (!latest) return null;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${group.name}, ${latest.subjectName}, ${formatLabel(latest.status)}`}
      onPress={onPress}
      className="rounded-2xl border p-3"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.outlineVariant,
      }}
    >
      <View className="w-full flex-row items-center gap-3">
        <CalendarDays size={20} color={colors.primary} />
        <View className="flex-1 gap-3">
          <Text
            disableTranslation
            style={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            {group.name}
          </Text>
          <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
            #{group.memberNumber} · {latest.subjectName}
          </Text>
          <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
            {translateKey(en.edir.eventsupport.latestReportDate)}:{" "}
            {new Date(latest.reportedAt).toLocaleDateString()}
          </Text>
        </View>
        <View
          className="h-12 min-w-12 items-center justify-center rounded-full"
          style={{ backgroundColor: colors.primaryContainer }}
        >
          <Text
            disableTranslation
            style={{
              color: colors.onPrimaryContainer,
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            {group.eventCount}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

function MemberSupportCaseRow({
  item,
  onPress,
}: {
  item: SupportCaseRow;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${item.subjectName}, ${formatLabel(item.status)}`}
      onPress={onPress}
      className="gap-3 rounded-2xl border p-3"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.outlineVariant,
      }}
    >
      <Text
        disableTranslation
        style={{
          color: colors.onSurface,
          fontFamily: "PlusJakartaSansSemiBold",
        }}
      >
        {item.name}
      </Text>
      <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
        #{item.memberNumber} · {item.subjectName}
      </Text>
      <Text disableTranslation style={{ color: colors.onSurfaceVariant }}>
        {formatLabel(item.benefitType)} · {formatLabel(item.status)}
      </Text>
    </TouchableOpacity>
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
  const queryClient = useQueryClient();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const openedFocusRef = useRef<string | null>(null);
  const openFocusedEventRef = useRef<(group: EventGroup) => void>(() => {});
  const data = query.data;

  const eventGroups = useMemo(() => {
    const groups = new Map<string, EventGroup>();
    const events = [...(data?.events ?? [])].sort(
      (a, b) => Date.parse(b.reportedAt) - Date.parse(a.reportedAt),
    );
    for (const event of events) {
      const key = event.membershipId ?? event.eventId;
      const current = groups.get(key);
      if (current) {
        current.events.push(event);
        current.eventCount += 1;
        continue;
      }
      const name =
        event.householdNameWhenRecorded || event.memberName || "EDIR member";
      groups.set(key, {
        kind: "EVENT_GROUP",
        id: key,
        name,
        status: event.status,
        searchText: `${name} ${event.memberNumber} ${event.subjectName} ${event.description ?? ""}`,
        membershipId: event.membershipId,
        memberNumber: event.memberNumber,
        eventCount: 1,
        events: [event],
      });
    }
    return [...groups.values()].map((group) => ({
      ...group,
      searchText: `${group.name} ${group.memberNumber} ${group.events
        .map((event) => `${event.subjectName} ${event.description ?? ""}`)
        .join(" ")}`,
    }));
  }, [data?.events]);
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
  const filterOptions = showOpenCases
    ? [...new Set(openCases.map((item) => item.benefitType))]
        .sort()
        .map((value) => ({
          value: `SUPPORT_${value}`,
          label: formatLabel(value),
        }))
    : [
        {
          value: "EVENT_PENDING_REVIEW",
          label: translateKey(en.edir.eventsupport.pendingReview),
        },
        {
          value: "EVENT_COUNT_ONE",
          label: translateKey(en.edir.eventsupport.oneEvent),
        },
        {
          value: "EVENT_COUNT_MULTIPLE",
          label: translateKey(en.edir.eventsupport.multipleEvents),
        },
      ];

  const openReportForm = () => {
    if (!data?.memberships.length) return;
    openBottomSheet({
      title: (
        <Text
          disableTranslation
          className="text-base"
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {translateKey(en.edir.eventsupport.reportADeath)}
        </Text>
      ),
      children: (
        <ReportEventForm
          memberships={data.memberships}
          tenantId={tenantId}
          serverDate={data.serverDate}
          onSubmit={async (input) => {
            await apiRequest(
              `/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/death-events`,
              { method: "POST", data: input },
            );
            await queryClient.invalidateQueries({
              queryKey: memberBenefitsQueryKey(tenantId),
            });
          }}
        />
      ),
      snapPoints: "auto",
      fitToContents: true,
      scrollableContent: false,
      containerStyle: {
        body: { paddingHorizontal: 0 },
        header: { paddingHorizontal: 20 },
      },
    });
  };

  const openEventDetails = (group: EventGroup) => {
    router.push({
      pathname: "/edir/events-support/member/[membershipId]",
      params: {
        membershipId: group.membershipId ?? group.id,
        memberName: group.name,
      },
    });
  };
  const openCaseDetails = (item: SupportCaseRow) => {
    const event = data?.events.find(
      (candidate) => candidate.eventId === item.eventId,
    );
    const group = eventGroups.find(
      (candidate) => candidate.id === (event?.membershipId ?? event?.eventId),
    );
    if (group) {
      openEventDetails(group);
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
  openFocusedEventRef.current = openEventDetails;

  useEffect(() => {
    if (!focusEventId || !data || openedFocusRef.current === focusEventId)
      return;
    const event = data.events.find(
      (candidate) => candidate.eventId === focusEventId,
    );
    if (!event) return;
    const group = eventGroups.find(
      (candidate) => candidate.id === (event.membershipId ?? event.eventId),
    );
    if (!group) return;
    openedFocusRef.current = focusEventId;
    openFocusedEventRef.current(group);
  }, [data, eventGroups, focusEventId]);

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

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <Header
        title={translateKey(en.edir.eventsupport.eventsAndSupport)}
        showBackIcon={false}
        actions={
          data?.memberships.length
            ? [
                {
                  icon: <PlusCircle size={22} color={colors.onPrimary} />,
                  onPress: openReportForm,
                  animated: false,
                  accessibilityLabel: translateKey(
                    en.edir.eventsupport.reportADeath,
                  ),
                },
              ]
            : []
        }
      />
      <SearchableFilterListScreen<EventGroup | SupportCaseRow>
        collapsible
        items={showOpenCases ? caseRows : eventGroups}
        totalCount={showOpenCases ? caseRows.length : eventGroups.length}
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
            ? i18n.t(translateKey(en.edir.eventsupport.openBenefitCases))
            : i18n.t(translateKey(en.edir.eventsupport.memberEvents))
        }
        itemLabel={
          showOpenCases
            ? i18n.t(translateKey(en.edir.eventsupport.openBenefitCases))
            : i18n.t(translateKey(en.edir.eventsupport.eventsAndSupport))
        }
        searchPlaceholder={i18n.t(
          translateKey(en.edir.eventsupport.searchMembersOrPeopleAffected),
        )}
        searchAccessibilityLabel={i18n.t(
          translateKey(en.edir.eventsupport.searchEdirEventsAndSupportCases),
        )}
        filterLabel={i18n.t(
          translateKey(en.edir.eventsupport.eventAndSupportType),
        )}
        filterSheetTitle={i18n.t(
          translateKey(en.edir.eventsupport.filterEventsAndSupport),
        )}
        filterOptions={filterOptions}
        allFilterLabel={i18n.t(
          translateKey(en.edir.eventsupport.allEventsAndSupportTypes),
        )}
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
        renderItem={(item) =>
          item.kind === "EVENT_GROUP" ? (
            <MemberEventRow
              group={item}
              onPress={() => openEventDetails(item)}
            />
          ) : (
            <MemberSupportCaseRow
              item={item}
              onPress={() => openCaseDetails(item)}
            />
          )
        }
        emptyTitle={
          showOpenCases
            ? i18n.t(translateKey(en.edir.eventsupport.noOpenBenefitCases))
            : i18n.t(translateKey(en.edir.eventsupport.noEventsYet))
        }
        // emptyMessage={i18n.t(
        //   translateKey(
        //     showOpenCases
        //       ? en.edir.eventsupport.yourOpenSupportCasesWillAppearHere
        //       : en.edir.eventsupport.yourReportedEventsWillAppearHere,
        //   ),
        // )}
        noResultsMessage={i18n.t(
          i18n.t(
            translateKey(
              en.edir.eventsupport.noEventsOrSupportCasesMatchTheseFilters,
            ),
          ),
        )}
        loading={query.isFetching && !query.data}
        refreshing={query.isFetching}
        onRefresh={() => void query.refetch()}
        error={
          query.isError && query.data
            ? getErrorMessage(
                query.error,
                i18n.t(
                  translateKey(
                    en.edir.eventsupport
                      .weCouldNotLoadEdirEventsAndSupportCheckYourConnectionAndTryAgain,
                  ),
                ),
              )
            : undefined
        }
        onRetry={() => void query.refetch()}
      />
    </View>
  );
}
