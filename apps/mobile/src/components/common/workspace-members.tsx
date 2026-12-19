import FlatList from "@/src/components/common/flat-list";
import { Select } from "@/src/components/ui/select";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { TextInput, textInputMode } from "@/src/components/ui/text-inputs";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import type { MenuItemtype } from "@/src/components/common/menu";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import {
  ChevronDown,
  ChevronUp,
  Search,
  SlidersHorizontal,
  UsersRound,
  X,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from "react-native";
import { Checkbox, useTheme } from "react-native-paper";
import { WorkspaceMemberCard } from "./workspace-components";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey, translateText } from "@/i18n/translationUtil";
import i18n from "@/i18n";

export type SearchableListItem = {
  id: string;
  name?: string;
  tenantId?: string;
  avatarUri?: string | null;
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

export type WorkspaceMemberFilterGroup = {
  id: string;
  label: string;
  options: WorkspaceMemberFilterOption[];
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
  filterGroups,
  singleSelectFilterGroups,
  initialFilterValues,
  initialSingleSelectFilters,
  allFilterValue,
  allFilterLabel,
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
  filterGroups?: WorkspaceMemberFilterGroup[];
  singleSelectFilterGroups?: WorkspaceMemberFilterGroup[];
  initialFilterValues: Record<string, string[]>;
  initialSingleSelectFilters: Record<string, string>;
  allFilterValue: string;
  allFilterLabel: string;
  pageSizeLabel: string;
  onApply: (
    filterValue: string,
    page: number,
    pageSize: number,
    filterValues: Record<string, string[]>,
    singleSelectFilters: Record<string, string>,
  ) => void;
  onReset: () => void;
}) {
  const { colors } = useTheme();
  const translatedFilterLabel = translateText(filterLabel, i18n.t);
  const closeBottomSheet = useBottomSheetStore(
    (state) => state.closeBottomSheet,
  );
  const [filterValue, setFilterValue] = useState(initialFilterValue);
  const [filterValues, setFilterValues] = useState(initialFilterValues);
  const [singleSelectFilters, setSingleSelectFilters] = useState(
    initialSingleSelectFilters,
  );
  const [page, setPage] = useState(initialPage);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const pageCount = Math.max(1, Math.ceil(totalCount / pageSize));
  const selectedFilterCount = filterGroups?.length
    ? Object.values(filterValues).reduce(
        (total, selected) => total + selected.length,
        0,
      )
    : singleSelectFilterGroups?.length
      ? Object.values(singleSelectFilters).filter(
          (value) => value !== allFilterValue,
        ).length
      : Number(filterValue !== allFilterValue);
  const activeCount =
    selectedFilterCount +
    (pageSize !== defaultPageSize ? 1 : 0) +
    (page > 1 ? 1 : 0);

  const pageOptions: MenuItemtype[] = Array.from(
    { length: pageCount },
    (_, index) => {
      const optionPage = index + 1;
      return {
        title: `${i18n.t(
          translateKey(en.common.page, "common.page"),
        )} ${optionPage}`,
        value: optionPage,
        onPress: () => setPage(optionPage),
      };
    },
  );
  const filterOptionItems: MenuItemtype[] = filterOptions.map(
    ({ value, label }) => ({
      title: label,
      value,
      onPress: () => setFilterValue(value),
    }),
  );
  const pageSizeOptions: MenuItemtype[] = pageSizes.map((size) => ({
    title: `${size} ${i18n.t(
      translateKey(en.common.perPage, "common.perPage"),
    )}`,
    value: size,
    onPress: () => {
      setPageSize(size);
      setPage(1);
    },
  }));

  return (
    <View className="px-4 pb-4">
      {filterGroups?.length ? (
        <ScrollView
          style={{ maxHeight: 300, marginBottom: 20 }}
          showsVerticalScrollIndicator={false}
        >
          <Text
            disableTranslation
            style={[font.medium, { color: colors.onSurface, marginBottom: 10 }]}
          >
            {translatedFilterLabel}
          </Text>
          {filterGroups.map((group) => (
            <View key={group.id} style={{ marginBottom: 12 }}>
              <SectionHeader
                title={group.label}
                onReset={() =>
                  setFilterValues((current) => ({
                    ...current,
                    [group.id]: [],
                  }))
                }
              />
              {group.options.map((option) => {
                const checked = (filterValues[group.id] ?? []).includes(
                  option.value,
                );
                return (
                  <TouchableOpacity
                    key={option.value}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    onPress={() =>
                      setFilterValues((current) => {
                        const selected = current[group.id] ?? [];
                        return {
                          ...current,
                          [group.id]: checked
                            ? selected.filter((value) => value !== option.value)
                            : [...selected, option.value],
                        };
                      })
                    }
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 8,
                      minHeight: 48,
                      paddingHorizontal: 0,
                    }}
                  >
                    <Checkbox
                      status={checked ? "checked" : "unchecked"}
                      color={colors.primary}
                    />
                    <Text
                      disableTranslation
                      style={{
                        flex: 1,
                        color: colors.onSurface,
                        ...font.medium,
                      }}
                    >
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </ScrollView>
      ) : singleSelectFilterGroups?.length ? (
        <View style={{ gap: 12, marginBottom: 20 }}>
          <Text
            disableTranslation
            style={[font.medium, { color: colors.onSurface, marginBottom: 2 }]}
          >
            {translatedFilterLabel}
          </Text>
          {singleSelectFilterGroups.map((group) => {
            const options = [
              { value: allFilterValue, label: allFilterLabel },
              ...group.options,
            ];
            const value = singleSelectFilters[group.id] ?? allFilterValue;
            return (
              <View key={group.id}>
                <FieldLabel>{group.label}</FieldLabel>
                <Select
                  value={
                    options.find((option) => option.value === value)?.label ??
                    allFilterLabel
                  }
                  headerTitle={group.label}
                  data={options.map((option) => ({
                    title: option.label,
                    value: option.value,
                    onPress: () =>
                      setSingleSelectFilters((current) => ({
                        ...current,
                        [group.id]: option.value,
                      })),
                  }))}
                  containerStyle={{ marginBottom: 0 }}
                  style={{ width: "100%" }}
                />
              </View>
            );
          })}
        </View>
      ) : (
        <>
          <SectionHeader
            title={translatedFilterLabel}
            onReset={() => setFilterValue(allFilterValue)}
          />
          <View className="mb-6">
            <Select
              value={
                filterOptions.find((option) => option.value === filterValue)
                  ?.label ?? filterValue
              }
              headerTitle={translatedFilterLabel}
              data={filterOptionItems}
              menuSearch={{
                placeholder: `${i18n.t(
                  translateKey(en.common.search, "common.search"),
                )} ${translatedFilterLabel.toLocaleLowerCase()}`,
                filterKey: "title",
                emptyText: i18n.t(
                  translateKey(
                    en.common.noResultsFound,
                    "common.noResultsFound",
                  ),
                ),
              }}
              containerStyle={{ marginBottom: 0 }}
              style={{ width: "100%" }}
            />
          </View>
        </>
      )}

      {/* Pagination */}
      <SectionHeader
        title={i18n.t(translateKey(en.common.pagination, "common.pagination"))}
        onReset={() => {
          setPageSize(defaultPageSize);
          setPage(1);
        }}
      />
      <View className="flex-row gap-3 mb-5">
        <View className="flex-1">
          <FieldLabel>
            {i18n.t(translateKey(en.common.page, "common.page"))}
          </FieldLabel>
          <Select
            value={i18n.t(translateKey(en.common.pageOf, "common.pageOf"), {
              page,
              total: pageCount,
            })}
            headerTitle={i18n.t(
              translateKey(en.common.selectPage, "common.selectPage"),
            )}
            data={pageOptions}
            disabled={!canPaginate}
            containerStyle={{ flex: 1, marginBottom: 0 }}
            style={{ width: "100%" }}
          />
        </View>
        <View className="flex-1">
          <FieldLabel>{pageSizeLabel}</FieldLabel>
          <Select
            value={`${pageSize} ${i18n.t(
              translateKey(en.common.perPage, "common.perPage"),
            )}`}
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
          title={i18n.t(translateKey(en.common.resetAll, "common.resetAll"))}
          textColor={colors.primary}
          mode={buttonMode.OUTLINE}
          className="flex-1 h-[52px] mb-0 rounded-xl"
          style={{ backgroundColor: colors.secondaryContainer }}
          onPress={() => {
            setFilterValues({});
            setSingleSelectFilters(
              Object.fromEntries(
                (singleSelectFilterGroups ?? []).map((group) => [
                  group.id,
                  allFilterValue,
                ]),
              ),
            );
            onReset();
            closeBottomSheet();
          }}
          labelStyle={{
            fontFamily: "PlusJakartaSansMedium",
            fontSize: scale(12),
          }}
        />
        <Button
          title={`${i18n.t(
            translateKey(en.common.applyFilters, "common.applyFilters"),
          )}${activeCount ? `(${activeCount})` : ""}`}
          className="flex-1 h-[52px] mb-0 rounded-xl"
          onPress={() => {
            onApply(
              filterValue,
              page,
              pageSize,
              filterValues,
              singleSelectFilters,
            );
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
  description?: string;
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
      {description ? (
        <Text
          disableTranslation
          className="text-xs leading-[18px] text-center"
          style={{ color: colors.onSurfaceVariant }}
        >
          {description}
        </Text>
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Screen                                                                     */
/* -------------------------------------------------------------------------- */

export type SearchableFilterListScreenProps<TItem extends SearchableListItem> =
  {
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
    refreshing?: boolean;
    onRefresh?: () => void;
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
    filterGroups?: WorkspaceMemberFilterGroup[];
    singleSelectFilterGroups?: WorkspaceMemberFilterGroup[];
    showFilterButton?: boolean;
    collapsible?: boolean;
    initialFilterValues?: Record<string, string[]>;
    initialSingleSelectFilters?: Record<string, string>;
    allFilterValue?: string;
    allFilterLabel?: string;
    initialFilterValue?: string;
    searchTextForItem?: (item: TItem) => string;
    matchesFilter?: (item: TItem, filterValue: string) => boolean;
    matchesFilterGroups?: (
      item: TItem,
      filterValues: Record<string, string[]>,
    ) => boolean;
    onFilterGroupsChange?: (filterValues: Record<string, string[]>) => void;
    matchesSingleSelectFilterGroups?: (
      item: TItem,
      filterValues: Record<string, string>,
    ) => boolean;
    onSingleSelectFilterGroupsChange?: (
      filterValues: Record<string, string>,
    ) => void;
    renderItem?: (item: TItem) => ReactNode;
    headerActions?: ReactNode;
    toolbarActions?: ReactNode;
    embedded?: boolean;
  };

export function SearchableFilterListScreen<TItem extends SearchableListItem>({
  embedded = false,
  items,
  totalCount,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  emptyTitle = translateKey(en.members.noMembersYet),
  emptyMessage = translateKey(en.members.noMembersHaveJoinedThisWorkspaceYet),
  noResultsMessage = translateKey(en.members.noMembersMatchTheseFilters),
  searchBeforeFetch = false,
  hasSearchCriteria = true,
  clientSidePagination = false,
  loading = false,
  refreshing = false,
  onRefresh,
  error,
  onRetry,
  onSearch,
  defaultPageSize = 10,
  title = translateKey(en.common.members, "common.members"),
  itemLabel = "members",
  searchPlaceholder = "Search by name or member number",
  searchAccessibilityLabel = translateKey(en.members.searchMembers),
  searchPromptTitle = translateKey(en.members.searchTheMemberRegister),
  searchPromptDescription = translateKey(
    en.members.searchByMemberNameOrNumberOrOpenFiltersToChooseAStatus,
  ),
  searchLoadingMessage = translateKey(en.members.searchingMembers),
  filterSheetTitle = translateKey(en.members.filterBy),
  filterLabel = translateKey(en.common.status, "common.status"),
  pageSizeLabel = translateKey(en.members.membersPerPage),
  clearSearchAccessibilityLabel = translateKey(en.members.clearMemberSearch),
  searchPromptIcon = "members",
  filterOptions,
  filterGroups,
  singleSelectFilterGroups,
  showFilterButton = true,
  collapsible = true,
  initialFilterValues = {},
  initialSingleSelectFilters = {},
  allFilterValue = "ALL",
  allFilterLabel = "All",
  initialFilterValue,
  searchTextForItem,
  matchesFilter,
  matchesFilterGroups,
  onFilterGroupsChange,
  matchesSingleSelectFilterGroups,
  onSingleSelectFilterGroupsChange,
  renderItem,
  headerActions,
  toolbarActions,
}: SearchableFilterListScreenProps<TItem>) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [searchInput, setSearchInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [filterValue, setFilterValue] = useState(
    initialFilterValue ?? allFilterValue,
  );
  const [filterValues, setFilterValues] =
    useState<Record<string, string[]>>(initialFilterValues);
  const [singleSelectFilters, setSingleSelectFilters] = useState<
    Record<string, string>
  >(initialSingleSelectFilters);
  const [optionsExpanded, setOptionsExpanded] = useState(true);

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
  }, [allFilterLabel, allFilterValue, filterOptions, items, searchBeforeFetch]);

  const filteredItems = useMemo(() => {
    const term = appliedSearch.toLocaleLowerCase();
    return items.filter((item) => {
      if (filterGroups?.length) {
        const matchesGroups = matchesFilterGroups
          ? matchesFilterGroups(item, filterValues)
          : filterGroups.every((group) => {
              const selected = filterValues[group.id] ?? [];
              return (
                selected.length === 0 ||
                selected.some((value) =>
                  group.options.some(
                    (option) =>
                      option.value === value &&
                      (item.status?.toUpperCase() === value.toUpperCase() ||
                        item.searchText
                          ?.toUpperCase()
                          .includes(value.toUpperCase()) === true),
                  ),
                )
              );
            });
        if (!matchesGroups) return false;
      } else if (singleSelectFilterGroups?.length) {
        const matchesGroups = matchesSingleSelectFilterGroups
          ? matchesSingleSelectFilterGroups(item, singleSelectFilters)
          : singleSelectFilterGroups.every((group) => {
              const selected = singleSelectFilters[group.id] ?? allFilterValue;
              return (
                selected === allFilterValue ||
                group.options.some(
                  (option) =>
                    option.value === selected &&
                    (item.status?.toUpperCase() === selected.toUpperCase() ||
                      item.searchText
                        ?.toUpperCase()
                        .includes(selected.toUpperCase()) === true),
                )
              );
            });
        if (!matchesGroups) return false;
      } else if (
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
    matchesFilterGroups,
    filterGroups,
    filterValues,
    singleSelectFilterGroups,
    singleSelectFilters,
    matchesSingleSelectFilterGroups,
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
  const selectedFilterCount = filterGroups?.length
    ? Object.values(filterValues).reduce(
        (total, selected) => total + selected.length,
        0,
      )
    : singleSelectFilterGroups?.length
      ? Object.values(singleSelectFilters).filter(
          (value) => value !== allFilterValue,
        ).length
      : Number(filterValue !== allFilterValue);
  const activeFilterCount =
    selectedFilterCount +
    (pageSize !== defaultPageSize ? 1 : 0) +
    (page > 1 ? 1 : 0);
  const hasActiveFilters =
    Boolean(appliedSearch) ||
    (filterGroups?.length
      ? Object.values(filterValues).some((values) => values.length > 0)
      : singleSelectFilterGroups?.length
        ? Object.values(singleSelectFilters).some(
            (value) => value !== allFilterValue,
          )
        : filterValue !== allFilterValue);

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
    setFilterValues({});
    const defaultSingleSelectFilters = Object.fromEntries(
      (singleSelectFilterGroups ?? []).map((group) => [
        group.id,
        allFilterValue,
      ]),
    );
    setSingleSelectFilters(defaultSingleSelectFilters);
    onPageSizeChange(defaultPageSize);
    onPageChange(1);
    if (filterGroups?.length) onFilterGroupsChange?.({});
    else if (singleSelectFilterGroups?.length) {
      onSingleSelectFilterGroupsChange?.(defaultSingleSelectFilters);
    } else {
      onSearch?.("", allFilterValue);
    }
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
      snapPoints: [
        filterGroups?.length || singleSelectFilterGroups?.length
          ? "85%"
          : "50%",
      ],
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
          filterGroups={filterGroups}
          singleSelectFilterGroups={singleSelectFilterGroups}
          initialFilterValues={filterValues}
          initialSingleSelectFilters={singleSelectFilters}
          allFilterValue={allFilterValue}
          allFilterLabel={allFilterLabel}
          pageSizeLabel={pageSizeLabel}
          onApply={(
            nextFilterValue,
            nextPage,
            nextPageSize,
            nextFilterValues,
            nextSingleSelectFilters,
          ) => {
            if (filterGroups?.length) {
              setFilterValues(nextFilterValues);
              onFilterGroupsChange?.(nextFilterValues);
            } else if (singleSelectFilterGroups?.length) {
              setSingleSelectFilters(nextSingleSelectFilters);
              onSingleSelectFilterGroupsChange?.(nextSingleSelectFilters);
            } else {
              setFilterValue(nextFilterValue);
            }
            setAppliedSearch(searchInput.trim());
            onPageSizeChange(nextPageSize);
            onPageChange(nextPage);
            if (!filterGroups?.length && !singleSelectFilterGroups?.length) {
              onSearch?.(searchInput.trim(), nextFilterValue);
            }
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
  const countSummary =
    !showInitialPrompt && !loading && !error ? (
      <Text
        disableTranslation
        className="text-[11px]"
        style={{ color: colors.onSurfaceVariant }}
      >
        {visibleItems.length} {`${translateText(en.common.show, i18n.t)} ·`}{" "}
        {listTotalCount} {translateKey(en.common.total)}{" "}
        {translateText(
          itemLabel === "members" ? en.common.members : itemLabel,
          i18n.t,
        ).toLocaleLowerCase()}
      </Text>
    ) : null;
  const titleSummary = (
    <View className="flex-1 gap-0.5">
      <Text
        disableTranslation
        className="text-base leading-6"
        style={[font.semibold, { color: colors.onSurface }]}
      >
        {title}
      </Text>
      {countSummary}
    </View>
  );
  const searchField = (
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
      style={{ marginTop: 0, marginBottom: 0 }}
      outlineStyle={{
        backgroundColor: colors.surface,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.outline,
      }}
    />
  );
  const filterButton = showFilterButton ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${translateText(en.common.open, i18n.t)} ${translateText(itemLabel === "members" ? en.common.members : itemLabel, i18n.t)} ${translateText(en.common.filtersAndPagination, i18n.t)}`}
      onPress={showFilterSheet}
      className="w-11 h-11 items-center justify-center rounded-xl border"
      style={{
        borderColor: activeFilterCount > 0 ? colors.primary : colors.outline,
        backgroundColor:
          activeFilterCount > 0 ? colors.primaryContainer : colors.surface,
      }}
    >
      <SlidersHorizontal
        size={20}
        color={activeFilterCount > 0 ? colors.primary : colors.onSurfaceVariant}
      />
      {activeFilterCount > 0 ? (
        <View
          className="absolute -top-1.5 -right-1.5 min-w-4 h-4 rounded-full px-1 items-center justify-center"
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
  ) : null;
  const searchOptions = collapsible ? (
    <View
      style={{
        marginHorizontal: 16,
        marginTop: 8,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: colors.outlineVariant,
        borderRadius: 12,
        backgroundColor: colors.surface,
        overflow: "hidden",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: optionsExpanded }}
          onPress={() => setOptionsExpanded((expanded) => !expanded)}
          style={{
            minHeight: 54,
            flex: 1,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            paddingLeft: 12,
            paddingRight: 8,
            paddingVertical: 8,
          }}
        >
          <SlidersHorizontal size={18} color={colors.primary} />
          {titleSummary}
          {optionsExpanded ? (
            <ChevronUp size={18} color={colors.onSurfaceVariant} />
          ) : (
            <ChevronDown size={18} color={colors.onSurfaceVariant} />
          )}
        </Pressable>
        {headerActions ? (
          <View style={{ paddingRight: 12 }}>{headerActions}</View>
        ) : null}
      </View>
      {optionsExpanded ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
            padding: 10,
            gap: 8,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}>{searchField}</View>
            {filterButton}
          </View>
          {toolbarActions}
        </View>
      ) : null}
    </View>
  ) : (
    <View className="px-4 pt-4 pb-3 gap-3.5">
      {searchField}
      <View className="flex-row items-center justify-between gap-3">
        <View className="flex-1 mx-2">{titleSummary}</View>
        {headerActions}
        {filterButton}
      </View>
    </View>
  );

  return (
    <View className={embedded ? undefined : "flex-1"}>
      {searchOptions}
      {!collapsible && toolbarActions ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
          {toolbarActions}
        </View>
      ) : null}

      <View className={embedded ? undefined : "flex-1"}>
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
              title={`${title} ${i18n.t(
                translateKey(en.common.unavailable, "common.unavailable"),
              )}`}
              description={error}
            />
            {onRetry ? (
              <Button
                title={i18n.t(
                  translateKey(en.common.tryAgain, "common.tryAgain"),
                )}
                onPress={onRetry}
                mode={buttonMode.OUTLINE}
                tranparent
                textColor={colors.primary}
                className="mb-0"
              />
            ) : null}
          </View>
        ) : embedded ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 24, gap: 8 }}>
            {visibleItems.length ? (
              visibleItems.map((item) => (
                <View key={item.id}>
                  {renderItem ? (
                    renderItem(item)
                  ) : (
                    <WorkspaceMemberCard
                      name={item.name ?? ""}
                      tenantId={item.tenantId}
                      avatarUri={item.avatarUri}
                      details={item.details ?? ""}
                      status={item.status ?? ""}
                      onPress={item.onPress}
                    />
                  )}
                </View>
              ))
            ) : (
              <EmptyListState
                title={hasActiveFilters ? noResultsMessage : emptyTitle}
              />
            )}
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
                  tenantId={item.tenantId}
                  avatarUri={item.avatarUri}
                  details={item.details ?? ""}
                  status={item.status ?? ""}
                  onPress={item.onPress}
                />
              )
            }
            keyExtractor={(member) => member.id}
            emptyDataTitle={
              hasActiveFilters ? noResultsMessage : `${emptyTitle}`
            }
            alternateRowStyle={false}
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={colors.primary}
                  colors={[colors.primary]}
                />
              ) : undefined
            }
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
