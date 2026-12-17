import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { apiRequest } from "@/src/services/api";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useTheme } from "react-native-paper";
import { router } from "expo-router";
import { CalendarDays, ChevronRight, Wallet } from "lucide-react-native";
import { WorkspaceMessage } from "../../equb/workspace-shared";
import {
  formatLabel,
  workspaceBase,
  type EventGroup,
  type SupportCaseRow,
} from "./events-support-model";
import type { EdirData } from "../types";
import { ReportEventForm } from "./report-event-form";
import { EvidencePreview } from "../contributions/evidence-preview";
import {
  benefitsQueryKey,
  useWorkspaceEdirBenefits,
} from "./events-support-data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { getErrorMessage } from "@/src/utils/error-message";

function EventSupportListItem({
  item,
  onPress,
}: {
  item: EventGroup | SupportCaseRow;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const isEvent = item.kind === "EVENT_GROUP";
  const subtitle = isEvent
    ? `Member #${item.memberNumber}`
    : `Member #${item.memberNumber} · ${
        item.subjectName === item.name
          ? "Member affected"
          : `For ${item.subjectName}`
      }`;
  const latestReportDate = isEvent
    ? new Date(item.events[0]!.reportedAt).toLocaleDateString()
    : null;
  const supportingText = isEvent
    ? null
    : `${formatLabel(item.benefitType)} · Opened ${new Date(item.openedAt).toLocaleDateString()}`;
  const badgeLabel = isEvent
    ? `${item.eventCount} event${item.eventCount === 1 ? "" : "s"}`
    : formatLabel(item.status);
  const badgeBackground = isEvent
    ? colors.secondaryContainer
    : colors.tertiaryContainer;
  const badgeColor = isEvent
    ? colors.onSecondaryContainer
    : colors.onTertiaryContainer;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={i18n.t(translateKey(en.edir.valueValueOpenDetails), {
        value0: item.name,
        value1: subtitle,
      })}
      onPress={onPress}
      className="rounded-2xl border px-3 py-3.5"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.outlineVariant,
      }}
    >
      <View className="flex-row items-center gap-3">
        <View
          className="h-11 w-11 items-center justify-center rounded-full"
          style={{ backgroundColor: colors.surfaceVariant }}
        >
          {isEvent ? (
            <CalendarDays size={20} color={colors.primary} />
          ) : (
            <Wallet size={20} color={colors.primary} />
          )}
        </View>
        <View className="min-w-0 flex-1 gap-3">
          <Text
            disableTranslation
            numberOfLines={1}
            className="text-sm"
            style={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            {item.name}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            className="text-xs"
            style={{ color: colors.onSurfaceVariant }}
          >
            {subtitle}
          </Text>
          {latestReportDate ? (
            <Text
              disableTranslation
              className="text-xs"
              style={{ color: colors.onSurfaceVariant }}
            >
              {translateKey(en.edir.eventsupport.latestReportDate)}:{" "}
              {latestReportDate}
            </Text>
          ) : null}
          {supportingText ? (
            <Text
              disableTranslation
              numberOfLines={1}
              className="text-xs"
              style={{ color: colors.onSurfaceVariant }}
            >
              {supportingText}
            </Text>
          ) : null}
        </View>
        <View
          className="min-h-11 min-w-11 items-center justify-center rounded-full px-2.5 py-1"
          style={{ backgroundColor: badgeBackground }}
        >
          <Text
            disableTranslation
            className="text-xs"
            style={{
              color: badgeColor,
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            {badgeLabel}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.onSurfaceVariant} />
      </View>
    </TouchableOpacity>
  );
}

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
        .sort(
          (a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt),
        ),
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
    return [
      ...options,
      ...[...new Set(openCases.map((item) => item.benefitType))]
        .sort()
        .map((value) => ({
          value: `SUPPORT_${value}`,
          label: formatLabel(value),
        })),
    ];
  }, [openCases, showOpenCases]);

  const openReportForm = useCallback(() => {
    if (!workspaceId || !benefitData?.memberships.length) return;
    openBottomSheet({
      title: (
        <Text
          disableTranslation
          className="text-bold"
          style={{
            fontFamily: "PlusJakartaSansSemiBold",
            color: colors.onSurface,
          }}
        >
          {translateKey(en.workspace.recordMemberEvent)}
        </Text>
      ),
      children: (
        <ReportEventForm
          memberships={benefitData.memberships}
          tenantId={tenantId}
          workspaceId={workspaceId}
          serverDate={benefitData.serverDate}
          onSubmit={async (input) => {
            await apiRequest(
              `${workspaceBase(tenantId, workspaceId)}/death-events`,
              {
                method: "POST",
                data: input,
              },
            );
            await queryClient.invalidateQueries({
              queryKey: benefitsKey,
            });
          }}
        />
      ),
      snapPoints: ["60%"],
      scrollableContent: false,
      containerStyle: {
        body: {
          paddingHorizontal: 0,
        },
        header: {
          paddingRight: 20,
          paddingLeft: 20,
        },
      },
    });
  }, [
    benefitData?.memberships,
    openBottomSheet,
    queryClient,
    tenantId,
    workspaceId,
  ]);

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
    router.push({
      pathname: "/edir/events-support/member/[membershipId]",
      params: {
        membershipId: group.id,
        memberName: group.name,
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
        collapsible
        items={showOpenCases ? caseRows : [...eventGroups, ...caseRows]}
        totalCount={
          showOpenCases
            ? openCases.length
            : eventGroups.length + openCases.length
        }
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
        filterLabel={translateKey(en.edir.eventsupport.eventAndSupportType)}
        filterSheetTitle={translateKey(
          en.edir.eventsupport.filterEventsAndSupport,
        )}
        filterOptions={filterOptions}
        allFilterLabel={translateKey(
          en.edir.eventsupport.allEventsAndSupportTypes,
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
