import FlatList from "@/src/components/common/flat-list";
import { RadioGroup } from "@/src/components/common/radio-group";
import { Select } from "@/src/components/ui/select";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { ListFilter } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { WorkspaceMemberCard } from "./workspace-components";

export type WorkspaceMemberListItem = {
  id: string;
  name: string;
  details: string;
  status: string;
  searchText?: string;
  onPress?: () => void;
};

const pageSizes = [10, 20];

function MemberFilterSheet({
  initialSearch,
  initialStatus,
  statuses,
  onApply,
}: {
  initialSearch: string;
  initialStatus: string;
  statuses: string[];
  onApply: (search: string, status: string) => void;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [search, setSearch] = useState(initialSearch);
  const [status, setStatus] = useState(initialStatus);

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
          accessibilityLabel="Search by name, details, or status"
          placeholder="Search members"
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
        label="Member status"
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
          style={styles.filterAction}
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

export function WorkspaceMembersScreen({
  eyebrow,
  members,
  totalCount,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  emptyTitle = "No members yet",
  emptyMessage = "No members have joined this workspace yet.",
  noResultsMessage = "No members match these filters.",
}: {
  eyebrow: string;
  members: WorkspaceMemberListItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  emptyTitle?: string;
  emptyMessage?: string;
  noResultsMessage?: string;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const statuses = useMemo(
    () => [...new Set(members.map((member) => member.status))].sort(),
    [members],
  );
  const filteredMembers = useMemo(() => {
    const term = search.toLocaleLowerCase();
    return members.filter((member) => {
      if (statusFilter !== "ALL" && member.status !== statusFilter)
        return false;
      if (!term) return true;
      const searchable = [
        member.name,
        member.details,
        member.status,
        member.searchText,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      return searchable.includes(term);
    });
  }, [members, search, statusFilter]);
  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const pageOptions = Array.from({ length: pageCount }, (_, index) => {
    const optionPage = index + 1;
    return {
      title: `Page ${optionPage}`,
      value: optionPage,
      onPress: () => onPageChange(optionPage),
    };
  });
  const pageSizeOptions = pageSizes.map((size) => ({
    title: `${size} per page`,
    value: size,
    onPress: () => onPageSizeChange(size),
  }));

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
            onPageChange(1);
          }}
        />
      ),
    });
  };

  const countText = `${filteredMembers.length} shown on this page · ${totalCount} total`;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text
          disableTranslation
          style={[styles.eyebrow, { color: colors.primary }]}
        >
          {eyebrow}
        </Text>
        {/* <View style={styles.titleRow}>
          <Text
            disableTranslation
            style={[styles.title, { color: colors.onSurface }]}
          >
            Members
          </Text>
        </View> */}
        <Text
          disableTranslation
          style={[styles.body, { color: colors.onSurfaceVariant }]}
        >
          {countText}
        </Text>
        <View style={styles.paginationRow}>
          <View className="flex-row items-center gap-4">
            <Select
              label="Page"
              value={`${page}/${pageCount}`}
              placeholder="Page"
              headerTitle="Select page"
              data={pageOptions}
              containerStyle={styles.pageSelectContainer}
              style={styles.pageSelect}
            />
            <Select
              label="Per page"
              value={String(pageSize)}
              placeholder="Rows"
              headerTitle="Members per page"
              data={pageSizeOptions}
              containerStyle={styles.sizeSelectContainer}
              style={styles.sizeSelect}
            />
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Filter members"
            onPress={showFilterSheet}
            style={[styles.filterButton, { borderColor: colors.outline }]}
          >
            <ListFilter size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </View>
      <FlatList<WorkspaceMemberListItem>
        data={filteredMembers}
        renderItem={({ item }) => (
          <WorkspaceMemberCard
            name={item.name}
            details={item.details}
            status={item.status}
            onPress={item.onPress}
          />
        )}
        keyExtractor={(member) => member.id}
        emptyDataTitle={
          totalCount ? noResultsMessage : `${emptyTitle}. ${emptyMessage}`
        }
        alternateRowStyle={false}
        contentContainerStyle={styles.content}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    padding: 16,
    gap: 8,
  },
  eyebrow: {
    fontSize: scale(9),
    letterSpacing: 2,
    fontFamily: "PlusJakartaSansBold",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  title: {
    flex: 1,
    fontSize: scale(20),
    lineHeight: scale(28),
    fontFamily: "PlusJakartaSansBold",
  },
  body: {
    fontSize: scale(12),
    lineHeight: scale(20),
  },
  paginationRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  filterButton: {
    width: 44,
    height: 50,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 4,
  },
  pageSelectContainer: {
    // width: 88,
    marginBottom: 0,
  },
  pageSelect: {
    // width: 88,
  },
  sizeSelectContainer: {
    width: 100,
    marginBottom: 0,
  },
  sizeSelect: {
    width: 100,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    gap: 8,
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
});
