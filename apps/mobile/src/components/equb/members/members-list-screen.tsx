import {
  SearchableFilterListScreen,
  type WorkspaceMemberFilterGroup,
} from "@/src/components/common/workspace-members";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { WorkspaceMemberCard } from "../../common/workspace-components";
import { formatStatus, WorkspaceMessage } from "../workspace-shared";
import { useParticipants } from "./members-data";
import {
  memberStatusOptions,
  payoutStatusOptions,
  positionsLabel,
  savingLabel,
  type EqubCycle,
  type EqubParticipation,
  type MembersScope,
} from "./types";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export function MembersListScreen({
  scope,
  cycle,
  canRead,
  canReadPersons,
}: {
  scope: MembersScope;
  cycle: EqubCycle;
  canRead: boolean;
  canReadPersons: boolean;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [payoutFilter, setPayoutFilter] = useState("ALL");
  const query = useParticipants(
    scope,
    {
      page,
      pageSize,
      search,
      status: statusFilter,
      payoutStatus: payoutFilter,
    },
    canRead,
  );

  if (!canRead) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.members.memberAccessUnavailable)}
        description={translateKey(
          en.equb.youDoNotHavePermissionToViewEqubMembers,
        )}
      />
    );
  }

  const restricted = canReadPersons ? "Name unavailable" : "Restricted";
  const items = (query.data?.items ?? []).map((member: EqubParticipation) => ({
    id: member.cycleParticipationId,
    tenantId: scope.tenantId,
    avatarUri: member.avatarUri,
    name: member.personName ?? restricted,
    details: [
      `Position ${positionsLabel(member)}`,
      member.phone,
      `${savingLabel(member, cycle)} / round`,
      member.role && member.role !== "Member" ? member.role : undefined,
    ]
      .filter(Boolean)
      .join(" · "),
    status: formatStatus(member.currentStatus),
    searchText: member.payoutStatus ?? "NOT_SCHEDULED",
    onPress: () =>
      router.push(`/equb/member/${member.cycleParticipationId}` as Href),
  }));
  const filterGroups: WorkspaceMemberFilterGroup[] = [
    {
      id: "status",
      label: translateKey(en.edir.member.status, "edir.member.status"),
      options: memberStatusOptions,
    },
    {
      id: "payoutStatus",
      label: translateKey(en.equb.members.payoutStatus),
      options: payoutStatusOptions,
    },
  ];

  return (
    <View style={{ flex: 1 }}>
      <SearchableFilterListScreen
        items={items}
        totalCount={query.data?.totalItems ?? 0}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(next) => {
          setPageSize(next);
          setPage(1);
        }}
        loading={query.isLoading}
        error={
          query.error && !query.data
            ? translateKey(en.equb.members.weCouldNotLoadEqubMembers)
            : undefined
        }
        onRetry={() => void query.refetch()}
        onSearch={(nextSearch) => {
          setSearch(nextSearch);
          setPage(1);
        }}
        searchTextForItem={() => search}
        matchesFilter={() => true}
        defaultPageSize={10}
        title={translateKey(en.equb.members.currentCycle)}
        itemLabel={translateKey(en.edir.members)}
        pageSizeLabel={translateKey(en.members.membersPerPage)}
        searchPlaceholder={translateKey(
          en.equb.members.searchNamePhoneOrPosition,
        )}
        searchAccessibilityLabel={translateKey(en.equb.searchEqubMembers)}
        clearSearchAccessibilityLabel={translateKey(
          en.members.clearMemberSearch,
        )}
        filterLabel={translateKey(en.edir.member.status, "edir.member.status")}
        singleSelectFilterGroups={filterGroups}
        initialSingleSelectFilters={{
          status: statusFilter,
          payoutStatus: payoutFilter,
        }}
        onSingleSelectFilterGroupsChange={(filters) => {
          setStatusFilter(filters.status ?? "ALL");
          setPayoutFilter(filters.payoutStatus ?? "ALL");
          setPage(1);
        }}
        emptyTitle={translateKey(en.members.noMembersYet)}
        emptyMessage={
          cycle.lifecycleStatus === "READY"
            ? "Add a member and assign one or more positions in this cycle."
            : "No positions have been enrolled in this cycle."
        }
        noResultsMessage={translateKey(en.members.noMembersMatchTheseFilters)}
        renderItem={(item) => (
          <WorkspaceMemberCard
            name={item.name}
            tenantId={item.tenantId}
            avatarUri={item.avatarUri}
            details={item.details}
            status={item.status}
            onPress={item.onPress}
          />
        )}
      />
    </View>
  );
}
