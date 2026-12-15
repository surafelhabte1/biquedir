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
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

function mapMember(
  member: Membership,
  tenantId: string,
): WorkspaceMemberListItem {
  const person = member.person;
  const name = [person.givenName, person.fatherName, person.grandfatherName]
    .filter(Boolean)
    .join(" ");

  return {
    id: member.membershipId,
    name,
    tenantId,
    avatarUri: person.avatarUri,
    details: `Member #${member.memberNumber}`,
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
  }>({ search: "", status: "ALL" });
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
        criteria.search,
        criteria.status === "ALL" ? undefined : criteria.status,
      ),
    enabled: Boolean(tenantId && workspaceId && data.actions?.readMembers),
    retry: false,
  });
  const memberships = query.data?.memberships ?? [];
  const members = memberships.map((member) => mapMember(member, tenantId));
  const { colors } = useTheme();

  if (!data.actions?.readMembers) {
    return (
      <View style={{ flex: 1, gap: 8, padding: 16 }}>
        <Text disableTranslation style={[{}, { color: colors.onSurface }]}>
          {translateKey(en.edir.memberstsx.membershipAccessUnavailable)}
        </Text>
        <Text style={[styles.body, { color: colors.onSurfaceVariant }]}>
          {translateKey(
            en.edir.memberstsx
              .contactYourOrganizationAdministratorToRequestAccessToMembershipRecords,
          )}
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
      loading={query.isFetching}
      error={
        query.isError && !query.data
          ? "Could not load the membership register."
          : undefined
      }
      onRetry={() => void query.refetch()}
      title={translateKey(en.more.members.title, "more.members.title")}
      itemLabel={translateKey(en.edir.members)}
      searchPlaceholder={translateKey(en.members.searchByMemberNameOrNumber)}
      searchAccessibilityLabel={translateKey(
        en.edir.memberstsx.searchEdirMembers,
      )}
      filterLabel={translateKey(en.edir.memberstsx.membershipStatus)}
      filterOptions={[
        {
          value: "ACTIVE",
          label: translateKey(en.common.active, "common.active"),
        },
        {
          value: "INACTIVE",
          label: translateKey(en.edir.inactive, "edir.inactive"),
        },
      ]}
      onSearch={(search: string, status: string) => {
        const normalizedSearch = search.trim();
        const normalizedStatus =
          status === "ACTIVE" || status === "INACTIVE" ? status : "ALL";
        setPage(1);
        setCriteria({ search: normalizedSearch, status: normalizedStatus });
      }}
      defaultPageSize={10}
      emptyTitle={translateKey(en.members.noMembersYet)}
      emptyMessage={translateKey(
        en.edir.addTheFirstMemberToBeginYourEdirRegister,
      )}
    />
  );
}
