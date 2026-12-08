import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { router, type Href } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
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
import { translateKey, translateText } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";
import { useTranslation } from "react-i18next";

// One filter control holds both the member and the payout status, so payout
// options carry a prefix that is split back out for the request.
const PAYOUT_PREFIX = "PAYOUT:";
function toQueryFilter(filterValue: string) {
  if (filterValue.startsWith(PAYOUT_PREFIX)) {
    return {
      status: "ALL",
      payoutStatus: filterValue.slice(PAYOUT_PREFIX.length),
    };
  }
  return { status: filterValue || "ALL", payoutStatus: "ALL" };
}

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
  const { t } = useTranslation();
  const filterOptions = [
    ...memberStatusOptions,
    ...payoutStatusOptions.map((option) => ({
      value: `${PAYOUT_PREFIX}${option.value}`,
      label: `${translateText(en.common.payout, t)}: ${translateText(option.label, t)}`,
    })),
  ];
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const query = useParticipants(
    scope,
    { page, pageSize, search, ...toQueryFilter(filter) },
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
    onPress: () =>
      router.push(`/equb/member/${member.cycleParticipationId}` as Href),
  }));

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
            ? "We could not load Equb members."
            : undefined
        }
        onRetry={() => void query.refetch()}
        onSearch={(nextSearch, nextFilter) => {
          setSearch(nextSearch);
          setFilter(nextFilter);
          setPage(1);
        }}
        // The server already searched and filtered this page.
        searchTextForItem={() => search}
        matchesFilter={() => true}
        defaultPageSize={10}
        title={translateKey(en.more.members.title, "more.members.title")}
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
        filterOptions={filterOptions}
        emptyTitle={translateKey(en.members.noMembersYet)}
        emptyMessage={
          cycle.lifecycleStatus === "READY"
            ? "Add a member and assign one or more positions in this cycle."
            : "No positions have been enrolled in this cycle."
        }
        noResultsMessage={translateKey(en.members.noMembersMatchTheseFilters)}
      />
    </View>
  );
}
