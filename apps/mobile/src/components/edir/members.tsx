import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import {
  WorkspaceMembersScreen,
  type WorkspaceMemberListItem,
} from "@/src/components/common/workspace-members";
import type { Membership } from "../../../../../packages/contracts/src/edir";
import type { EdirData } from "./types";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { loadMembershipDirectoryPage } from "./data";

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
  const { colors } = useTheme();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const workspaceId = data.workspace?.workspaceId;
  const query = useQuery({
    queryKey: ["edir-members", tenantId, workspaceId, page, pageSize],
    queryFn: () =>
      loadMembershipDirectoryPage(tenantId, workspaceId!, page, pageSize),
    initialData:
      page === 1 && pageSize === 20 ? (data.members ?? undefined) : undefined,
    enabled: Boolean(tenantId && workspaceId && data.actions?.readMembers),
    retry: false,
  });
  const memberships = query.data?.memberships ?? [];
  const members = memberships.map(mapMember);

  if (!data.actions?.readMembers) {
    return (
      <View style={styles.emptyState}>
        <Text
          disableTranslation
          style={[styles.sectionTitle, { color: colors.onSurface }]}
        >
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

  if (query.isLoading) {
    return (
      <View style={styles.emptyState}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (query.isError && !query.data) {
    return (
      <View style={styles.emptyState}>
        <Text
          disableTranslation
          style={[styles.sectionTitle, { color: colors.onSurface }]}
        >
          Members unavailable
        </Text>
        <Text disableTranslation style={[styles.body, { color: colors.error }]}>
          Could not load the membership register.
        </Text>
        <Button
          title="Try again"
          onPress={() => void query.refetch()}
          mode={buttonMode.OUTLINE}
          tranparent
          style={styles.addButton}
          textColor={colors.primary}
        />
      </View>
    );
  }

  return (
    <WorkspaceMembersScreen
      eyebrow="EDIR / MEMBERS"
      members={members}
      totalCount={query.data?.totalCount ?? members.length}
      page={page}
      pageSize={pageSize}
      onPageChange={setPage}
      onPageSizeChange={(nextPageSize) => {
        setPageSize(nextPageSize);
        setPage(1);
      }}
      emptyTitle="No members yet"
      emptyMessage="Add the first member to begin your Edir register."
    />
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    fontSize: scale(20),
    lineHeight: scale(32),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
  },
  addButton: {
    marginBottom: 0,
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    padding: 24,
    gap: 8,
  },
});
