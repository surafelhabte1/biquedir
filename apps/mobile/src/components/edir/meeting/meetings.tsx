import { SearchableFilterListScreen, type WorkspaceMemberFilterGroup } from "@/src/components/common/workspace-members";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { loadMeetingData, type EdirMeeting } from "../data";
import { MeetingCard } from "./meeting-card";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { meetingStatusLabel, meetingTypeLabel } from "./meeting-labels";

type MeetingItem = EdirMeeting & { id: string; name: string; searchText: string; details: string };

export function Meetings({ tenantId, workspaceId }: { tenantId: string; workspaceId: string }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const query = useQuery({ queryKey: ["edir-meetings", tenantId, workspaceId], queryFn: () => loadMeetingData(tenantId, workspaceId), retry: false });
  const items = useMemo<MeetingItem[]>(() => (query.data?.meetings ?? []).map((meeting) => ({
    ...meeting,
    id: meeting.meetingId,
    name: meeting.title,
    searchText: `${meeting.title} ${meeting.meetingType} ${meeting.location ?? ""}`,
    details: `${meetingTypeLabel(meeting.meetingType)} · ${meetingStatusLabel(meeting.status)}`,
  })), [query.data?.meetings, i18n.language]);
  const filters = useMemo<WorkspaceMemberFilterGroup[]>(() => [
    { id: "type", label: i18n.t(translateKey(en.common.type)), options: [...new Set(items.map((item) => item.meetingType))].sort().map((value) => ({ value, label: meetingTypeLabel(value) })) },
    { id: "status", label: i18n.t(translateKey(en.common.status)), options: [...new Set(items.map((item) => item.status))].sort().map((value) => ({ value, label: meetingStatusLabel(value) })) },
  ], [items, i18n.language]);
  return (
    <View style={{ flex: 1 }}>
      <SearchableFilterListScreen<MeetingItem>
        items={items}
        totalCount={items.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(value) => { setPageSize(value); setPage(1); }}
        loading={query.isLoading}
        error={query.error instanceof Error ? query.error.message : undefined}
        onRetry={() => void query.refetch()}
        onSearch={() => setPage(1)}
        searchTextForItem={(item) => item.searchText}
        matchesSingleSelectFilterGroups={(item, selected) =>
          ((selected.type ?? "ALL") === "ALL" || item.meetingType === selected.type) &&
          ((selected.status ?? "ALL") === "ALL" || item.status === selected.status)
        }
        onSingleSelectFilterGroupsChange={(selected) => { setTypeFilter(selected.type ?? "ALL"); setStatusFilter(selected.status ?? "ALL"); setPage(1); }}
        singleSelectFilterGroups={filters}
        initialSingleSelectFilters={{ type: typeFilter, status: statusFilter }}
        collapsible
        clientSidePagination
        defaultPageSize={10}
        title={i18n.t(translateKey(en.edir.meetings, "edir.meetings"))}
        itemLabel={i18n.t(translateKey(en.edir.meetings, "edir.meetings"))}
        searchPlaceholder={i18n.t(translateKey(en.edir.meeting.searchMeetings))}
        searchAccessibilityLabel={i18n.t(translateKey(en.edir.meeting.searchMeetings))}
        searchPromptTitle={i18n.t(translateKey(en.edir.meeting.searchPromptTitle))}
        searchPromptDescription={i18n.t(translateKey(en.edir.meeting.searchPromptDescription))}
        searchLoadingMessage={i18n.t(translateKey(en.edir.meeting.searchLoadingMessage))}
        pageSizeLabel={i18n.t(translateKey(en.edir.meeting.meetingsPerPage))}
        clearSearchAccessibilityLabel={i18n.t(translateKey(en.edir.meeting.clearMeetingSearch))}
        emptyTitle={i18n.t(translateKey(en.edir.meeting.noMeetingsHaveBeenScheduled))}
        emptyMessage={i18n.t(translateKey(en.edir.meeting.noMeetingsHaveBeenScheduled))}
        noResultsMessage={i18n.t(translateKey(en.edir.meeting.noMeetingsMatchYourSearch))}
        filterLabel={i18n.t(translateKey(en.edir.meeting.meetingFilters))}
        filterSheetTitle={i18n.t(translateKey(en.edir.meeting.meetingFilters))}
        allFilterLabel={i18n.t(translateKey(en.common.all))}
        renderItem={(item) => <MeetingCard meeting={item} onPress={() => router.push({ pathname: "/edir/meeting/[meetingId]", params: { meetingId: item.meetingId } })} />}
      />
    </View>
  );
}
