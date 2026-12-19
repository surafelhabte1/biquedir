import { Index as Header } from "@/src/components/common/header";
import {
  SearchableFilterListScreen,
  type SearchableListItem,
} from "@/src/components/common/workspace-members";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { InfoRow } from "@/src/components/common/workspace-components";
import { Text } from "@/src/components/ui/text";
import { CalendarDays, ChevronRight } from "lucide-react-native";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { formatLabel, type DeathEvent } from "./events-support-model";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

type ReportRow = SearchableListItem & {
  event: DeathEvent;
};

export function MemberReportedMemberDetails({
  tenantId,
  membershipId,
  memberName,
  events,
  refreshing,
  onRefresh,
}: {
  tenantId: string;
  membershipId: string;
  memberName: string;
  events: DeathEvent[];
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { colors } = useTheme();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const reports = useMemo<ReportRow[]>(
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

  return (
    <View className="flex-1">
      <Header
        title={
          memberName ||
          i18n.t(translateKey(en.edir.eventsupport.reportedMemberDetails))
        }
        showBackIcon
      />
      <SearchableFilterListScreen<ReportRow>
        collapsible
        items={reports}
        totalCount={reports.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(nextPageSize) => {
          setPageSize(nextPageSize);
          setPage(1);
        }}
        defaultPageSize={10}
        clientSidePagination
        title={i18n.t(translateKey(en.edir.eventsupport.reportsForMember))}
        itemLabel={i18n.t(translateKey(en.edir.eventsupport.familyEvents))}
        searchPlaceholder={i18n.t(
          translateKey(en.edir.eventsupport.searchMembersOrPeopleAffected),
        )}
        searchAccessibilityLabel={i18n.t(
          translateKey(en.edir.eventsupport.searchEdirEventsAndSupportCases),
        )}
        showFilterButton={false}
        searchTextForItem={(item) => item.searchText ?? ""}
        renderItem={(item) => (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${item.event.subjectName}, ${formatLabel(item.event.status)}`}
            onPress={() =>
              router.push({
                pathname: "/edir/events-support/report/[eventId]",
                params: {
                  eventId: item.event.eventId,
                  membershipId,
                  tenantId,
                },
              })
            }
            className="gap-2 rounded-2xl border p-3"
            style={{
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            }}
          >
            <View className="flex-row items-center gap-3">
              <View
                className="h-10 w-10 items-center justify-center rounded-full"
                style={{ backgroundColor: colors.primaryContainer }}
              >
                <CalendarDays size={18} color={colors.primary} />
              </View>
              <View className="flex-1 gap-1">
                <InfoRow
                  label={
                    <Text
                      disableTranslation
                      className="text-sm"
                      style={{
                        color: colors.onSurface,
                        marginBottom: 2,
                      }}
                    >
                      {item.event.subjectName}
                    </Text>
                  }
                  value={`${en.edir.eventsupport.reportedOn} ${new Date(item.event.reportedAt).toLocaleDateString()}`}
                />
              </View>
              <ChevronRight size={18} color={colors.onSurfaceVariant} />
            </View>
          </TouchableOpacity>
        )}
        emptyTitle={i18n.t(
          translateKey(en.edir.eventsupport.noReportsForThisMember),
        )}
        emptyMessage={i18n.t(
          translateKey(en.edir.eventsupport.noEventsOrSupportCases),
        )}
        noResultsMessage={i18n.t(
          translateKey(
            en.edir.eventsupport.noEventsOrSupportCasesMatchTheseFilters,
          ),
        )}
        refreshing={refreshing}
        onRefresh={onRefresh}
      />
    </View>
  );
}
