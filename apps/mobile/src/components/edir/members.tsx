import {
  SearchableFilterListScreen,
  type WorkspaceMemberListItem,
} from "@/src/components/common/workspace-members";
import type { Membership } from "../../../../../packages/contracts/src/edir";
import type { EdirData } from "./types";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { SetStateAction, useState } from "react";
import { loadMembershipDirectoryPage } from "./data";
import { styles } from "../equb/workspace-shared";
import { View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "react-native-paper";

function mapMember(member: Membership): WorkspaceMemberListItem {
  const person = member.person;
  const name = [person.givenName, person.fatherName, person.grandfatherName]
    .filter(Boolean)
    .join(" ");

  return {
    id: member.membershipId,
    name,
    details: `Member #${member.memberNumber}  -  Joined ${new Date(`${member.joinDate}T00:00:00`).toLocaleDateString()}`,
    status: member.status,
    searchText: [
      person.givenName,
      person.fatherName,
      person.grandfatherName,
      member.memberNumber,
    ]
      .filter(Boolean)
      .join(" "),
    onPress: () =>
      router.push({
        pathname: "/edir/member/[membershipId]",
        params: { membershipId: member.membershipId },
      }),
  };
}

export function Members({
  data,
  tenantId,
}: {
  data: EdirData;
  tenantId: string;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [criteria, setCriteria] = useState<{
    search: string;
    status: "ALL" | "ACTIVE" | "INACTIVE";
  } | null>(null);
  const workspaceId = data.workspace?.workspaceId;
  const query = useQuery({
    queryKey: [
      "edir-members",
      tenantId,
      workspaceId,
      criteria?.search,
      criteria?.status,
      page,
      pageSize,
    ],
    queryFn: () =>
      loadMembershipDirectoryPage(
        tenantId,
        workspaceId!,
        page,
        pageSize,
        criteria?.search,
        criteria?.status === "ALL" ? undefined : criteria?.status,
      ),
    enabled: Boolean(
      criteria && tenantId && workspaceId && data.actions?.readMembers,
    ),
    retry: false,
  });
  const memberships = query.data?.memberships ?? [];
  const members = memberships.map(mapMember);
  const { colors } = useTheme();

  if (!data.actions?.readMembers) {
    return (
      <View style={{ flex: 1, gap: 8, padding: 16 }}>
        <Text disableTranslation style={[{}, { color: colors.onSurface }]}>
          Membership access unavailable
        </Text>
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          Contact your organization administrator to request access to
          membership records.
        </Text>
      </View>
    );
  }

  return (
    <SearchableFilterListScreen
      items={members}
      totalCount={query.data?.totalCount ?? members.length}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(nextPageSize: SetStateAction<number>) => {
        setPageSize(nextPageSize);
        setPage(1);
      }}
      searchBeforeFetch
      hasSearchCriteria={criteria !== null}
      loading={query.isFetching && criteria !== null}
      error={
        query.isError && !query.data
          ? "Could not load the membership register."
          : undefined
      }
      onRetry={() => void query.refetch()}
      title="Members"
      itemLabel="members"
      searchPlaceholder="Search by member name or number"
      searchAccessibilityLabel="Search EDIR members"
      filterLabel="Membership status"
      filterOptions={[
        { value: "ACTIVE", label: "Active" },
        { value: "INACTIVE", label: "Inactive" },
      ]}
      onSearch={(search: string, status: string) => {
        const normalizedSearch = search.trim();
        const normalizedStatus =
          status === "ACTIVE" || status === "INACTIVE" ? status : "ALL";
        setPage(1);
        setCriteria({ search: normalizedSearch, status: normalizedStatus });
      }}
      defaultPageSize={10}
      emptyTitle="No members yet"
      emptyMessage="Add the first member to begin your Edir register."
    />
  );
}
