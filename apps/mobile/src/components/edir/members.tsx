import FlatList from "@/src/components/common/flat-list";
import Button, { buttonMode } from "@/src/components/ui/button";
import { RadioGroup } from "@/src/components/common/radio-group";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { useTenantStore } from "@/src/store/tenant.store";
import type { Membership } from "../../../../../packages/contracts/src/edir";
import type { EdirData } from "./types";
import { router } from "expo-router";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { ListFilter, PlusCircle } from "lucide-react-native";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { loadMembershipPage } from "./data";

type MembershipStatusFilter = string;

function MemberFilterSheet({
  initialSearch,
  initialStatus,
  statuses,
  onApply,
}: {
  initialSearch: string;
  initialStatus: MembershipStatusFilter;
  statuses: string[];
  onApply: (search: string, status: MembershipStatusFilter) => void;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState<MembershipStatusFilter>(initialStatus);

  return (
    <View style={styles.filterSheet}>
      <View style={styles.searchField}>
        <Text
          disableTranslation
          style={[styles.searchLabel, { color: colors.onSurfaceVariant }]}
        >
          Search members
        </Text>
        <BottomSheetTextInput
          accessibilityLabel="Search by name or member number"
          placeholder="Search by name or member number"
          placeholderTextColor={colors.onSurfaceVariant}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          style={[
            styles.searchInput,
            {
              color: colors.onSurface,
              borderColor: colors.outline,
              backgroundColor: colors.surface,
            },
          ]}
        />
      </View>
      <RadioGroup
        label="Membership status"
        items={[
          { value: "ALL", label: "All statuses" },
          ...statuses.map((item) => ({ value: item, label: item })),
        ]}
        value={status}
        onChangeText={setStatus}
      />
      <View style={styles.filterActions}>
        <Button
          title="Apply"
          style={styles.filterAction}
          onPress={() => {
            onApply(search.trim(), status);
            closeBottomSheet();
          }}
          labelStyle={{ fontSize: scale(14) }}
        />
        <Button
          title="Clear filters"
          mode={buttonMode.TEXT}
          style={{ ...styles.filterAction, borderColor: colors.outline }}
          textColor={colors.primary}
          onPress={() => {
            onApply("", "ALL");
            closeBottomSheet();
          }}
          labelStyle={{ fontSize: scale(14), color: colors.error }}
        />
      </View>
    </View>
  );
}

function MemberCard({
  member,
  onPress,
}: {
  member: Membership;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const fullName =
    member.person.displayName ||
    [
      member.person.givenName,
      member.person.fatherName,
      member.person.grandfatherName,
    ]
      .filter(Boolean)
      .join(" ");

  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.member,
        {
          backgroundColor: colors.surface,
          borderColor: colors.outline,
        },
      ]}
    >
      <View style={styles.memberTop}>
        <Text
          disableTranslation
          style={[styles.memberName, { color: colors.onSurface }]}
        >
          {fullName}
        </Text>
      </View>
      <View style={styles.memberFooter}>
        <Text
          disableTranslation
          style={[styles.memberDetails, { color: colors.onSurfaceVariant }]}
        >
          Member #{member.memberNumber}  -  Joined{" "}
          {new Date(`${member.joinDate}T00:00:00`).toLocaleDateString()}
        </Text>
        <Text
          disableTranslation
          style={[styles.memberStatus, { color: colors.primary }]}
        >
          {member.status}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

export function Members({
  data,
  tenantId,
  onAddMember,
}: {
  data: EdirData;
  tenantId: string;
  onAddMember: () => void;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<MembershipStatusFilter>("ALL");
  const workspaceId = data.workspace?.workspaceId;
  const {
    data: pages,
    isFetchingNextPage,
    isError,
    isLoading,
    refetch,
    fetchNextPage,
    hasNextPage,
  } = useInfiniteQuery({
    queryKey: ["edir-members", tenantId, workspaceId],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      loadMembershipPage(tenantId, workspaceId!, pageParam),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? (lastPage.nextCursor ?? undefined) : undefined,
    initialData: data.members
      ? { pages: [data.members], pageParams: [undefined] }
      : undefined,
    enabled: Boolean(tenantId && workspaceId && data.actions?.readMembers),
    retry: false,
  });
  const members = pages?.pages.flatMap((page) => page.memberships) ?? [];
  const statuses = [...new Set(members.map((member) => member.status))].sort();
  const normalizedSearch = search.toLocaleLowerCase();
  const filteredMembers = members.filter((member) => {
    if (statusFilter !== "ALL" && member.status !== statusFilter) return false;
    if (!normalizedSearch) return true;
    const person = member.person;
    const searchableText = [
      person.displayName,
      person.givenName,
      person.fatherName,
      person.grandfatherName,
      member.memberNumber,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase();
    return searchableText.includes(normalizedSearch);
  });

  const showFilterSheet = () => {
    openBottomSheet({
      title: "Filter members",
      fitToContents: true,
      containerStyle: {
        body: {
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
        },
        header: {
          paddingHorizontal: 16,
        },
      },
      children: (
        <MemberFilterSheet
          initialSearch={search}
          initialStatus={statusFilter}
          statuses={statuses}
          onApply={(nextSearch, nextStatus) => {
            setSearch(nextSearch);
            setStatusFilter(nextStatus);
          }}
        />
      ),
    });
  };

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

  if (isLoading) {
    return (
      <View style={styles.emptyState}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (isError && !pages) {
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
          onPress={() => void refetch()}
          mode={buttonMode.OUTLINE}
          tranparent
          style={{ ...styles.addButton, borderColor: colors.outline }}
          textColor={colors.primary}
        />
      </View>
    );
  }

  if (!members.length) {
    return (
      <View style={styles.emptyState}>
        <Text
          disableTranslation
          style={[styles.sectionTitle, { color: colors.onSurface }]}
        >
          No members yet
        </Text>
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          Add the first member to begin your Edir register.
        </Text>
        {data.actions.register && (
          <Button
            title="Add member"
            onPress={onAddMember}
            style={styles.addButton}
          />
        )}
      </View>
    );
  }

  return (
    <View style={styles.listScreen}>
      <View style={styles.listHeader}>
        <Text
          disableTranslation
          style={[styles.eyebrow, { color: colors.primary }]}
        >
          EDIR / MEMBERS
        </Text>
        <View style={styles.titleRow}>
          <Text
            disableTranslation
            style={[styles.sectionTitle, { color: colors.onSurface }]}
          >
            Members
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Filter members"
            onPress={showFilterSheet}
            style={[styles.filterButton, { borderColor: colors.outline }]}
          >
            <ListFilter size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          Showing {filteredMembers.length} of {members.length}
          {hasNextPage ? "+" : ""} loaded members
        </Text>
        {data.actions.register && (
          <Button
            title="Add member"
            onPress={onAddMember}
            style={styles.addButton}
            labelStyle={{ fontSize: scale(12) }}
            icon={() => <PlusCircle color={"#FFF"} />}
            iconPosition="leading"
          />
        )}
      </View>
      <FlatList<Membership>
        data={filteredMembers}
        renderItem={({ item }) => (
          <MemberCard
            member={item}
            onPress={() =>
              router.push({
                pathname: "/edir/member/[membershipId]",
                params: { membershipId: item.membershipId },
              })
            }
          />
        )}
        keyExtractor={(member) => member.membershipId}
        emptyDataTitle="No members match these filters."
        alternateRowStyle={false}
        contentContainerStyle={styles.content}
        ListFooter={
          <>
            {isError && (
              <Text
                disableTranslation
                style={[styles.body, { color: colors.error }]}
              >
                Could not load more members. Try again.
              </Text>
            )}
            {hasNextPage && (
              <Button
                title="View more members"
                onPress={() => void fetchNextPage()}
                loading={isFetchingNextPage}
                disabled={isFetchingNextPage}
                mode={buttonMode.OUTLINE}
                tranparent
                style={{ ...styles.addButton, borderColor: colors.outline }}
                textColor={colors.primary}
              />
            )}
          </>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  listScreen: {
    flex: 1,
  },
  listHeader: {
    padding: 16,
    gap: 12,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  filterButton: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  filterSheet: {
    paddingHorizontal: 16,
    gap: 12,
  },
  searchField: {
    gap: 4,
  },
  searchLabel: {
    fontSize: scale(12),
  },
  searchInput: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: scale(14),
  },
  filterActions: {
    gap: 4,
    marginTop: 8,
  },
  filterAction: {
    marginBottom: 0,
  },
  content: {
    padding: 16,
    paddingBottom: 28,
    gap: 4,
  },
  eyebrow: {
    fontSize: scale(9),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: scale(20),
    lineHeight: scale(32),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(22),
  },
  member: {
    padding: 14,
    borderWidth: 1,
    borderRadius: 10,
    // marginTop: 2,
  },
  memberTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  memberName: {
    flex: 1,
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  memberStatus: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansBold",
  },
  memberDetails: {
    fontSize: scale(12),
    flex: 1,
  },
  memberFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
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
