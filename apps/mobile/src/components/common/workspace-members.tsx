import FlatList from "@/src/components/common/flat-list";
import { Select } from "@/src/components/ui/select";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import type { MenuItemtype } from "@/src/components/common/menu";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { Search, SlidersHorizontal, UsersRound, X } from "lucide-react-native";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ActivityIndicator, View } from "react-native";
import { useTheme } from "react-native-paper";
import { WorkspaceMemberCard } from "./workspace-components";
import { scale } from "react-native-size-matters";

export type SearchableListItem = {
  id: string;
  name?: string;
  details?: string;
  status?: string;
  searchText?: string;
  onPress?: () => void;
};

export type WorkspaceMemberListItem = SearchableListItem;

export type WorkspaceMemberStatus = "ALL" | "ACTIVE" | "INACTIVE";

export type WorkspaceMemberFilterOption = {
  value: string;
  label: string;
};

const pageSizes = [10, 20];

// Custom font families are applied inline so they match whatever names are
// registered with expo-font, regardless of the Tailwind config.
const font = {
  medium: { fontFamily: "PlusJakartaSansMedium" },
  semibold: { fontFamily: "PlusJakartaSansSemiBold" },
} as const;

const formatStatus = (value: string) =>
  value === "ALL"
    ? "All"
    : value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();

const countActiveFilters = (
  filterValue: string,
  allFilterValue: string,
  page: number,
  pageSize: number,
  defaultPageSize: number,
) =>
  (filterValue !== allFilterValue ? 1 : 0) +
  (pageSize !== defaultPageSize ? 1 : 0) +
  (page > 1 ? 1 : 0);

/* -------------------------------------------------------------------------- */
/* Filter sheet building blocks                                               */
/* -------------------------------------------------------------------------- */

function SectionHeader({
  title,
  onReset,
}: {
  title: string;
  onReset: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View className="flex-row items-center justify-between mb-3.5">
      <Text
        disableTranslation
        className="text-base"
        style={[font.medium, { color: colors.onSurface }]}
      >
        {title}
      </Text>
    </View>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      className="grow basis-[30%] h-[52px] border rounded-2xl items-center justify-center"
      style={{
        borderColor: selected ? colors.primary : colors.outlineVariant,
        backgroundColor: selected ? colors.secondaryContainer : colors.surface,
      }}
    >
      <Text
        disableTranslation
        className="text-sm"
        style={[
          selected ? font.semibold : font.medium,
          { color: selected ? colors.primary : colors.onSurface },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function FieldLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      disableTranslation
      className="text-[13px] mb-2"
      style={{ color: colors.onSurfaceVariant }}
    >
      {children}
    </Text>
  );
}

function ListOptionsSheet({
  initialFilterValue,
  initialPage,
  initialPageSize,
  defaultPageSize,
  totalCount,
  canPaginate,
  filterLabel,
  filterOptions,
  allFilterValue,
  pageSizeLabel,
  onApply,
  onReset,
}: {
  initialFilterValue: string;
  initialPage: number;
  initialPageSize: number;
  defaultPageSize: number;
  totalCount: number;
  canPaginate: boolean;
  filterLabel: string;
  filterOptions: WorkspaceMemberFilterOption[];
  allFilterValue: string;
  pageSizeLabel: string;
  onApply: (filterValue: string, page: number, pageSize: number) => void;
  onReset: () => void;
}) {
  const { colors } = useTheme();
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [filterValue, setFilterValue] = useState(initialFilterValue);
  const [page, setPage] = useState(initialPage);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const activeCount = countActiveFilters(
    filterValue,
    allFilterValue,
    page,
    pageSize,
    defaultPageSize,
  );

  const pageOptions: MenuItemtype[] = Array.from(
    { length: pageCount },
    (_, index) => {
      const optionPage = index + 1;
      return {
        title: `Page ${optionPage}`,
        value: optionPage,
        onPress: () => setPage(optionPage),
      };
    },
  );
  const pageSizeOptions: MenuItemtype[] = pageSizes.map((size) => ({
    title: `${size} per page`,
    value: size,
    onPress: () => {
      setPageSize(size);
      setPage(1);
    },
  }));

  return (
    <View className="px-4 pb-4">
      <SectionHeader
        title={filterLabel}
        onReset={() => setFilterValue(allFilterValue)}
      />
      <View className="flex-row flex-wrap gap-2.5 mb-6">
        {filterOptions.map(({ value, label }) => (
          <FilterChip
            key={value}
            label={label}
            selected={filterValue === value}
            onPress={() => setFilterValue(value)}
          />
        ))}
      </View>

      {/* Pagination */}
      <SectionHeader
        title="Pagination"
        onReset={() => {
          setPageSize(defaultPageSize);
          setPage(1);
        }}
      />
      <View className="flex-row gap-3 mb-5">
        <View className="flex-1">
          <FieldLabel>Page</FieldLabel>
          <Select
            value={`Page ${page} of ${pageCount}`}
            headerTitle="Select page"
            data={pageOptions}
            disabled={!canPaginate}
            containerStyle={{ flex: 1, marginBottom: 0 }}
            style={{ width: "100%" }}
          />
        </View>
        <View className="flex-1">
          <FieldLabel>{pageSizeLabel}</FieldLabel>
          <Select
            value={`${pageSize} per page`}
            headerTitle={pageSizeLabel}
            data={pageSizeOptions}
            containerStyle={{ flex: 1, marginBottom: 0 }}
            style={{ width: "100%" }}
          />
        </View>
      </View>

      {/* Actions */}
      <View
        className="flex-row gap-3 border-t pt-5 mt-1"
        style={{ borderTopColor: colors.outlineVariant }}
      >
        <Button
          title="Reset All"
          textColor={colors.primary}
          mode={buttonMode.OUTLINE}
          className="flex-1 h-[52px] mb-0 rounded-xl"
          style={{ backgroundColor: colors.secondaryContainer }}
          onPress={() => {
            onReset();
            closeBottomSheet();
          }}
          labelStyle={{
            fontFamily: "PlusJakartaSansMedium",
            fontSize: scale(12),
          }}
        />
        <Button
          title={`Apply Filters${activeCount ? `(${activeCount})` : ""}`}
          className="flex-1 h-[52px] mb-0 rounded-xl"
          onPress={() => {
            onApply(filterValue, page, pageSize);
            closeBottomSheet();
          }}
          labelStyle={{
            fontFamily: "PlusJakartaSansMedium",
            fontSize: scale(12),
          }}
        />
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Empty state                                                                */
/* -------------------------------------------------------------------------- */

function EmptyListState({
  title,
  description,
  icon = "search",
}: {
  title: string;
  description: string;
  icon?: "search" | "members";
}) {
  const { colors } = useTheme();
  const Icon = icon === "members" ? UsersRound : Search;

  return (
    <View className="flex-1 items-center justify-center px-8 gap-2.5">
      <View
        className="w-[58px] h-[58px] rounded-[20px] items-center justify-center mb-1"
        style={{ backgroundColor: colors.secondaryContainer }}
      >
        <Icon size={28} color={colors.primary} />
      </View>
      <Text
        disableTranslation
        className="text-[15px] text-center"
        style={[font.semibold, { color: colors.onSurface }]}
      >
        {title}
      </Text>
      <Text
        disableTranslation
        className="text-xs leading-[18px] text-center"
        style={{ color: colors.onSurfaceVariant }}
      >
        {description}
      </Text>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Screen                                                                     */
/* -------------------------------------------------------------------------- */

export type SearchableFilterListScreenProps<
  TItem extends SearchableListItem,
> = {
  items: TItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  emptyTitle?: string;
  emptyMessage?: string;
  noResultsMessage?: string;
  searchBeforeFetch?: boolean;
  hasSearchCriteria?: boolean;
  clientSidePagination?: boolean;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  onSearch?: (search: string, filterValue: string) => void;
  defaultPageSize?: number;
  title?: string;
  itemLabel?: string;
  searchPlaceholder?: string;
  searchAccessibilityLabel?: string;
  searchPromptTitle?: string;
  searchPromptDescription?: string;
  searchLoadingMessage?: string;
  filterSheetTitle?: string;
  filterLabel?: string;
  pageSizeLabel?: string;
  clearSearchAccessibilityLabel?: string;
  searchPromptIcon?: "search" | "members";
  filterOptions?: WorkspaceMemberFilterOption[];
  allFilterValue?: string;
  allFilterLabel?: string;
  initialFilterValue?: string;
  searchTextForItem?: (item: TItem) => string;
  matchesFilter?: (item: TItem, filterValue: string) => boolean;
  renderItem?: (item: TItem) => ReactNode;
};

export function SearchableFilterListScreen<
  TItem extends SearchableListItem,
>({
  items,
  totalCount,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  emptyTitle = "No members yet",
  emptyMessage = "No members have joined this workspace yet.",
  noResultsMessage = "No members match these filters.",
  searchBeforeFetch = false,
  hasSearchCriteria = true,
  clientSidePagination = false,
  loading = false,
  error,
  onRetry,
  onSearch,
  defaultPageSize = 10,
  title = "Members",
  itemLabel = "members",
  searchPlaceholder = "Search by name or member number",
  searchAccessibilityLabel = "Search members",
  searchPromptTitle = "Search the member register",
  searchPromptDescription = "Search by member name or number, or open Filters to choose a status.",
  searchLoadingMessage = "Searching members...",
  filterSheetTitle = "Filter by:",
  filterLabel = "Status",
  pageSizeLabel = "Members per page",
  clearSearchAccessibilityLabel = "Clear member search",
  searchPromptIcon = "members",
  filterOptions,
  allFilterValue = "ALL",
  allFilterLabel = "All",
  initialFilterValue,
  searchTextForItem,
  matchesFilter,
  renderItem,
}: SearchableFilterListScreenProps<TItem>) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [filterValue, setFilterValue] = useState(
    initialFilterValue ?? allFilterValue,
  );

  const availableFilterOptions = useMemo(() => {
    const defaultOptions = [
      ...(searchBeforeFetch ? ["ACTIVE", "INACTIVE"] : []),
      ...items.map((item) => item.status?.toUpperCase() ?? ""),
    ]
      .filter(Boolean)
      .map((value) => ({ value, label: formatStatus(value) }));
    const options = filterOptions ?? defaultOptions;
    const uniqueOptions = new Map<string, WorkspaceMemberFilterOption>([
      [allFilterValue, { value: allFilterValue, label: allFilterLabel }],
    ]);
    for (const option of options) {
      if (!uniqueOptions.has(option.value)) {
        uniqueOptions.set(option.value, option);
      }
    }
    return [...uniqueOptions.values()];
  }, [
    allFilterLabel,
    allFilterValue,
    filterOptions,
    items,
    searchBeforeFetch,
  ]);

  const filteredItems = useMemo(() => {
    const term = appliedSearch.toLocaleLowerCase();
    return items.filter((item) => {
      if (
        filterValue !== allFilterValue &&
        !(matchesFilter
          ? matchesFilter(item, filterValue)
          : item.status?.toUpperCase() === filterValue.toUpperCase())
      ) {
        return false;
      }
      if (!term) return true;
      const searchable =
        searchTextForItem?.(item) ??
        [item.name, item.details, item.status, item.searchText]
          .filter(Boolean)
          .join(" ");
      return searchable.toLocaleLowerCase().includes(term);
    });
  }, [
    allFilterValue,
    appliedSearch,
    filterValue,
    matchesFilter,
    items,
    searchTextForItem,
  ]);

  const listTotalCount = clientSidePagination
    ? filteredItems.length
    : totalCount;
  const pageCount = Math.max(1, Math.ceil(listTotalCount / pageSize));
  const visibleItems = clientSidePagination
    ? filteredItems.slice((page - 1) * pageSize, page * pageSize)
    : filteredItems;
  const activeFilterCount = countActiveFilters(
    filterValue,
    allFilterValue,
    page,
    pageSize,
    defaultPageSize,
  );

  const submitSearch = () => {
    const search = searchInput.trim();
    setAppliedSearch(search);
    onPageChange(1);
    onSearch?.(search, filterValue);
  };

  const clearSearch = () => {
    setSearchInput("");
    setAppliedSearch("");
    onPageChange(1);
    onSearch?.("", filterValue);
  };

  const resetFilters = () => {
    setSearchInput("");
    setAppliedSearch("");
    setFilterValue(allFilterValue);
    onPageSizeChange(defaultPageSize);
    onPageChange(1);
    onSearch?.("", allFilterValue);
  };

  const showFilterSheet = () => {
    openBottomSheet({
      title: (
        <Text
          disableTranslation
          className="text-[13px] mt-1 mb-5"
          style={{ color: colors.onSurfaceVariant }}
        >
          {filterSheetTitle}
        </Text>
      ),
      snapPoints: ["50%"],
      children: (
        <ListOptionsSheet
          initialFilterValue={filterValue}
          initialPage={page}
          initialPageSize={pageSize}
          defaultPageSize={defaultPageSize}
          totalCount={listTotalCount}
          canPaginate={hasSearchCriteria && pageCount > 1}
          filterLabel={filterLabel}
          filterOptions={availableFilterOptions}
          allFilterValue={allFilterValue}
          pageSizeLabel={pageSizeLabel}
          onApply={(nextFilterValue, nextPage, nextPageSize) => {
            setFilterValue(nextFilterValue);
            setAppliedSearch(searchInput.trim());
            onPageSizeChange(nextPageSize);
            onPageChange(nextPage);
            onSearch?.(searchInput.trim(), nextFilterValue);
          }}
          onReset={resetFilters}
        />
      ),
      containerStyle: {
        header: { paddingHorizontal: 10 },
        body: { paddingHorizontal: 10 },
      },
    });
  };

  const showInitialPrompt = searchBeforeFetch && !hasSearchCriteria;

  return (
    <View className="flex-1">
      <View className="px-4 pt-4 pb-3 gap-3.5">
        <TextInput
          mode={textInputMode.OUTLINE}
          value={searchInput}
          onChangeText={setSearchInput}
          onSubmitEditing={submitSearch}
          returnKeyType="search"
          accessibilityLabel={searchAccessibilityLabel}
          placeholder={searchPlaceholder}
          right={
            searchInput
              ? () => (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={clearSearchAccessibilityLabel}
                    onPress={clearSearch}
                  >
                    <X size={18} color={colors.onSurfaceVariant} />
                  </TouchableOpacity>
                )
              : () => <Search size={19} color={colors.onSurfaceVariant} />
          }
          // inline so it reliably beats the shared input's default margins
          style={{ marginTop: 0, marginBottom: 0 }}
          outlineStyle={{
            backgroundColor: colors.outlineVariant,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: colors.primary,
          }}
        />

        <View className="flex-row items-center justify-between gap-3">
          <View className="flex-1 gap-0.5 mx-2">
            <Text
              disableTranslation
              className="text-lg leading-6"
              style={[font.medium, { color: colors.primary }]}
            >
              {title}
            </Text>
            {!showInitialPrompt && !loading && !error ? (
              <Text
                disableTranslation
                className="text-[11px]"
                style={{ color: colors.onSurfaceVariant }}
              >
                {visibleItems.length} shown · {listTotalCount} total {itemLabel}
              </Text>
            ) : null}
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Open ${itemLabel} filters and pagination`}
            onPress={showFilterSheet}
            className="w-10 h-10 items-center justify-center"
          >
            <SlidersHorizontal size={24} color={colors.onSurface} />
            {activeFilterCount > 0 ? (
              <View
                className="absolute top-0.5 right-0 min-w-4 h-4 rounded-full px-1 items-center justify-center"
                style={{ backgroundColor: colors.primary }}
              >
                <Text
                  disableTranslation
                  className="text-[9px]"
                  style={[font.semibold, { color: colors.onPrimary }]}
                >
                  {activeFilterCount}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>
      </View>

      <View className="flex-1">
        {showInitialPrompt ? (
          <EmptyListState
            icon={searchPromptIcon}
            title={searchPromptTitle}
            description={searchPromptDescription}
          />
        ) : loading ? (
          <View className="flex-1 items-center justify-center p-6 gap-3">
            <ActivityIndicator color={colors.primary} size="large" />
            <Text
              disableTranslation
              className="text-xs leading-[18px] text-center"
              style={{ color: colors.onSurfaceVariant }}
            >
              {searchLoadingMessage}
            </Text>
          </View>
        ) : error ? (
          <View className="flex-1 items-center justify-center p-6 gap-3">
            <EmptyListState
              title={`${title} unavailable`}
              description={error}
            />
            {onRetry ? (
              <Button
                title="Try again"
                onPress={onRetry}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                className="mb-0"
              />
            ) : null}
          </View>
        ) : (
          <FlatList
            data={visibleItems}
            renderItem={({ item }) =>
              renderItem ? (
                renderItem(item)
              ) : (
                <WorkspaceMemberCard
                  name={item.name ?? ""}
                  details={item.details ?? ""}
                  status={item.status ?? ""}
                  onPress={item.onPress}
                />
              )
            }
            keyExtractor={(member) => member.id}
            emptyDataTitle={
              listTotalCount ||
              appliedSearch ||
              filterValue !== allFilterValue
                ? noResultsMessage
                : `${emptyTitle}. ${emptyMessage}`
            }
            alternateRowStyle={false}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: 24,
              gap: 8,
            }}
          />
        )}
      </View>
    </View>
  );
}

type WorkspaceMembersScreenProps = Omit<
  SearchableFilterListScreenProps<WorkspaceMemberListItem>,
  "items"
> & {
  members: WorkspaceMemberListItem[];
};

export function WorkspaceMembersScreen({
  members,
  ...props
}: WorkspaceMembersScreenProps) {
  return <SearchableFilterListScreen {...props} items={members} />;
}
