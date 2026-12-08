import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { apiRequest } from "@/src/services/api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { useTheme } from "react-native-paper";
import { CalendarDays, ChevronRight, Wallet } from "lucide-react-native";
import { WorkspaceMessage } from "../../equb/workspace-shared";
import { EventDetails, EventDetailsHeader } from "./events-support-details";
import {
  formatLabel,
  workspaceBase,
  type BenefitPageData,
  type EventGroup,
  type SupportCaseRow,
} from "./events-support-model";
import type { EdirData } from "../types";
import { ReportEventForm } from "./report-event-form";
import {
  SupportPaymentForm,
  SupportPaymentHeader,
} from "./support-payment-form";
import {
  AssignObligationForm,
  AssignObligationHeader,
} from "./assign-obligation-form";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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
    ? `Member #${item.memberNumber} · Latest ${new Date(item.events[0]!.reportedAt).toLocaleDateString()}`
    : `Member #${item.memberNumber} · ${
        item.subjectName === item.name
          ? "Member affected"
          : `For ${item.subjectName}`
      }`;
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
        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row items-center justify-between gap-2">
            <Text
              disableTranslation
              numberOfLines={1}
              className="flex-1 text-sm"
              style={{
                color: colors.onSurface,
                fontFamily: "PlusJakartaSansSemiBold",
              }}
            >
              {item.name}
            </Text>
            <View
              className="rounded-full px-2.5 py-1"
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
          </View>
          <Text
            disableTranslation
            numberOfLines={1}
            className="text-xs"
            style={{ color: colors.onSurfaceVariant }}
          >
            {subtitle}
          </Text>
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
        <ChevronRight size={18} color={colors.onSurfaceVariant} />
      </View>
    </TouchableOpacity>
  );
}

export function EdirEventsSupport({
  data,
  tenantId,
  registerRecordMemberEventAction,
}: {
  data: EdirData;
  tenantId: string;
  registerRecordMemberEventAction: (onPress?: () => void) => void;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const setBottomSheetProps = useBottomSheetStore(
    (state) => state.setBottomSheetProps,
  );
  const queryClient = useQueryClient();
  const workspace = data.workspace;
  const workspaceId = workspace?.workspaceId;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const query = useQuery({
    queryKey: ["edir-benefits", tenantId, workspaceId],
    queryFn: () => {
      if (!workspaceId) {
        throw new Error(
          translateKey(
            en.edir.eventsupport.cannotLoadEventsWithoutAnEdirWorkspace,
          ),
        );
      }
      return apiRequest<BenefitPageData>(
        `${workspaceBase(tenantId, workspaceId)}/benefits`,
      );
    },
    enabled: Boolean(workspaceId && data.actions?.readMembers),
    retry: false,
  });
  const benefitData = query.data;

  const eventGroups = useMemo(() => {
    const groups = new Map<string, EventGroup>();
    for (const event of benefitData?.events ?? []) {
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
    () => (benefitData?.cases ?? []).filter((item) => item.status === "OPEN"),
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
  const filterOptions = useMemo(
    () => [
      {
        value: "EVENT_COUNT_ONE",
        label: translateKey(en.edir.eventsupport.oneEvent),
      },
      {
        value: "EVENT_COUNT_MULTIPLE",
        label: translateKey(en.edir.eventsupport.multipleEvents),
      },
      ...[...new Set(openCases.map((item) => item.benefitType))]
        .sort()
        .map((value) => ({
          value: `SUPPORT_${value}`,
          label: formatLabel(value),
        })),
    ],
    [openCases],
  );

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
          onSubmit={async (input) => {
            await apiRequest(
              `${workspaceBase(tenantId, workspaceId)}/death-events`,
              {
                method: "POST",
                data: input,
              },
            );
            await queryClient.invalidateQueries({
              queryKey: ["edir-benefits", tenantId, workspaceId],
            });
          }}
        />
      ),
      snapPoints: ["60%"],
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

  const renderEventDetails = (group: EventGroup) => (
    <EventDetails
      group={group}
      cases={benefitData?.cases ?? []}
      assistance={benefitData?.eventAssistance ?? []}
      memberships={benefitData?.memberships ?? []}
      amountSettings={benefitData?.amountSettings}
      canManageSupport={data?.actions?.manageGovernance ?? false}
      onRecordSupport={(event, _item, remainingAmount) => {
        const returnToDetails = () =>
          setBottomSheetProps({
            title: <EventDetailsHeader group={group} />,
            showCloseIcon: false,
            children: renderEventDetails(group),
          });
        setBottomSheetProps({
          title: (
            <SupportPaymentHeader event={event} onBack={returnToDetails} />
          ),
          showCloseIcon: false,
          children: (
            <SupportPaymentForm
              event={event}
              remainingAmount={remainingAmount}
              onBack={returnToDetails}
              onSubmit={async (input) => {
                await apiRequest(
                  `${workspaceBase(tenantId, workspace.workspaceId)}/death-events/${encodeURIComponent(event.eventId)}/support`,
                  {
                    method: "POST",
                    data: input,
                  },
                );
                await queryClient.invalidateQueries({
                  queryKey: ["edir-benefits", tenantId, workspaceId],
                });
              }}
            />
          ),
        });
      }}
      onAssignObligation={(event) => {
        const returnToDetails = () =>
          setBottomSheetProps({
            title: <EventDetailsHeader group={group} />,
            showCloseIcon: false,
            children: renderEventDetails(group),
          });
        setBottomSheetProps({
          title: (
            <AssignObligationHeader event={event} onBack={returnToDetails} />
          ),
          showCloseIcon: false,
          children: (
            <AssignObligationForm
              event={event}
              memberships={benefitData?.memberships ?? []}
              assistance={benefitData?.eventAssistance ?? []}
              onBack={returnToDetails}
              onSubmit={async (input) => {
                await apiRequest(
                  `${workspaceBase(tenantId, workspace.workspaceId)}/death-events/${encodeURIComponent(event.eventId)}/assistance`,
                  {
                    method: "POST",
                    data: input,
                  },
                );
                await queryClient.invalidateQueries({
                  queryKey: ["edir-benefits", tenantId, workspaceId],
                });
              }}
            />
          ),
        });
      }}
    />
  );

  const showEventDetails = (group: EventGroup) => {
    openBottomSheet({
      title: <EventDetailsHeader group={group} />,
      children: renderEventDetails(group),
      snapPoints: ["75%"],
      containerStyle: {
        body: {
          paddingHorizontal: 10,
        },
        header: {
          paddingRight: 10,
          paddingLeft: 10,
        },
      },
      showCloseIcon: false,
    });
  };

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
            <Text
              key={`${item.caseId}-${index}`}
              disableTranslation
              className="text-xs"
            >
              {fulfillment.paymentMethod
                ? formatLabel(fulfillment.paymentMethod)
                : formatLabel(fulfillment.type)}
              : {fulfillment.amount ?? "-"} {fulfillment.currency}
              {fulfillment.date
                ? ` · ${new Date(fulfillment.date).toLocaleDateString()}`
                : ""}
            </Text>
          ))}
        </View>
      ),
      snapPoints: ["50%"],
    });
  };

  return (
    <View className="flex-1">
      <SearchableFilterListScreen<EventGroup | SupportCaseRow>
        items={[...eventGroups, ...caseRows]}
        totalCount={eventGroups.length + openCases.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(nextPageSize) => {
          setPageSize(nextPageSize);
          setPage(1);
        }}
        defaultPageSize={10}
        clientSidePagination
        title={translateKey(en.edir.eventsupport.edirEventsAndSupport)}
        itemLabel={translateKey(en.edir.eventsupport.eventsAndSupportCases)}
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
        matchesFilter={(item, value) =>
          item.kind === "EVENT_GROUP"
            ? value === "EVENT_COUNT_MULTIPLE"
              ? item.eventCount > 1
              : value === "EVENT_COUNT_ONE" && item.eventCount === 1
            : value === `SUPPORT_${item.benefitType}`
        }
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
      />
    </View>
  );
}
