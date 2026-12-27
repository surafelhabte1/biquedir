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
  ChevronLeft,
  ChevronRight,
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
  StyleSheet,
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
  onReset?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={sheetStyles.sectionHead}>
      <Text
        disableTranslation
        style={[sheetStyles.sectionTitle, { color: colors.onSurfaceVariant }]}
      >
        {title.toLocaleUpperCase()}
      </Text>
      {onReset ? (
        <Pressable accessibilityRole="button" onPress={onReset} hitSlop={8}>
          <Text
            disableTranslation
            style={[sheetStyles.resetLink, { color: colors.primary }]}
          >
            {i18n.t(translateKey(en.common.reset, "common.reset"))}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function FieldLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text
      disableTranslation
      style={[sheetStyles.fieldLabel, { color: colors.onSurface }]}
    >
      {children}
    </Text>
  );
}

/** Chips are used while the options fit comfortably; longer lists keep a searchable select. */
const MAX_CHIP_OPTIONS = 12;

function OptionChips({
  options,
  value,
  onChange,
}: {
  options: WorkspaceMemberFilterOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={sheetStyles.chips}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            style={[
              sheetStyles.chip,
              selected
                ? {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  }
                : {
                    backgroundColor: colors.surface,
                    borderColor: colors.outline,
                  },
            ]}
          >
            <Text
              disableTranslation
              numberOfLines={1}
              style={[
                sheetStyles.chipText,
                { color: selected ? colors.onPrimary : colors.onSurface },
              ]}
            >
              {translateText(option.label, i18n.t)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function StepButton({
  icon: Icon,
  label,
  disabled,
  onPress,
}: {
  icon: typeof ChevronLeft;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={[sheetStyles.stepButton, { opacity: disabled ? 0.35 : 1 }]}
    >
      <Icon size={18} color={colors.onSurface} />
    </Pressable>
  );
}

const sheetStyles = StyleSheet.create({
  sheet: { paddingHorizontal: 6, paddingBottom: 12, gap: 14 },
  section: { gap: 10 },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitle: {
    fontSize: scale(10.5),
    letterSpacing: 0.6,
    fontFamily: "PlusJakartaSansBold",
  },
  resetLink: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  fieldLabel: {
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
    marginBottom: 6,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    borderWidth: 1,
    borderRadius: 99,
    height: 32,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  chipText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  divider: { borderTopWidth: 1, borderStyle: "dashed" },
  paginationRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  stepper: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  stepButton: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  stepLabel: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  perPage: { flexDirection: "row", alignItems: "center", gap: 6 },
  perPageLabel: { fontSize: scale(11) },
  actions: { flexDirection: "row", gap: 10, paddingTop: 2 },
  action: { flex: 1 },
  actionContent: { height: 44 },
  actionLabel: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
});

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

  const filterOptionItems: MenuItemtype[] = filterOptions.map(
    ({ value, label }) => ({
      title: label,
      value,
      onPress: () => setFilterValue(value),
    }),
  );

  const resetAll = () => {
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
  };

  return (
    <View style={sheetStyles.sheet}>
      {filterGroups?.length ? (
        <ScrollView
          style={{ maxHeight: 300 }}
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
        <View style={sheetStyles.section}>
          <SectionHeader
            title={translatedFilterLabel}
            onReset={() =>
              setSingleSelectFilters(
                Object.fromEntries(
                  singleSelectFilterGroups.map((group) => [
                    group.id,
                    allFilterValue,
                  ]),
                ),
              )
            }
          />
          {singleSelectFilterGroups.map((group) => {
            const options = [
              { value: allFilterValue, label: allFilterLabel },
              ...group.options,
            ];
            const value = singleSelectFilters[group.id] ?? allFilterValue;
            const choose = (next: string) =>
              setSingleSelectFilters((current) => ({
                ...current,
                [group.id]: next,
              }));
            return (
              <View key={group.id}>
                <FieldLabel>{group.label}</FieldLabel>
                {options.length <= MAX_CHIP_OPTIONS ? (
                  <OptionChips
                    options={options}
                    value={value}
                    onChange={choose}
                  />
                ) : (
                  <Select
                    value={
                      options.find((option) => option.value === value)?.label ??
                      allFilterLabel
                    }
                    headerTitle={group.label}
                    data={options.map((option) => ({
                      title: option.label,
                      value: option.value,
                      onPress: () => choose(option.value),
                    }))}
                    containerStyle={{ marginBottom: 0 }}
                    style={{ width: "100%" }}
                  />
                )}
              </View>
            );
          })}
        </View>
      ) : (
        <View style={sheetStyles.section}>
          <SectionHeader
            title={translatedFilterLabel}
            onReset={() => setFilterValue(allFilterValue)}
          />
          {filterOptions.length <= MAX_CHIP_OPTIONS ? (
            <OptionChips
              options={filterOptions}
              value={filterValue}
              onChange={setFilterValue}
            />
          ) : (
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
          )}
        </View>
      )}

      <View
        style={[sheetStyles.divider, { borderTopColor: colors.outlineVariant }]}
      />

      <View style={sheetStyles.section}>
        <SectionHeader
          title={i18n.t(
            translateKey(en.common.pagination, "common.pagination"),
          )}
          onReset={() => {
            setPageSize(defaultPageSize);
            setPage(1);
          }}
        />
        <View style={sheetStyles.paginationRow}>
          <View
            style={[
              sheetStyles.stepper,
              {
                borderColor: colors.outline,
                backgroundColor: colors.surface,
                opacity: canPaginate ? 1 : 0.6,
              },
            ]}
          >
            <StepButton
              icon={ChevronLeft}
              label={i18n.t(
                translateKey(en.common.previousPage, "common.previousPage"),
              )}
              disabled={!canPaginate || page <= 1}
              onPress={() => setPage((current) => Math.max(1, current - 1))}
            />
            <Text
              disableTranslation
              style={[sheetStyles.stepLabel, { color: colors.onSurface }]}
            >
              {i18n.t(translateKey(en.common.pageOf, "common.pageOf"), {
                page: Math.min(page, pageCount),
                total: pageCount,
              })}
            </Text>
            <StepButton
              icon={ChevronRight}
              label={i18n.t(
                translateKey(en.common.nextPage, "common.nextPage"),
              )}
              disabled={!canPaginate || page >= pageCount}
              onPress={() =>
                setPage((current) => Math.min(pageCount, current + 1))
              }
            />
          </View>
          <View style={sheetStyles.perPage}>
            <OptionChips
              options={pageSizes.map((size) => ({
                value: String(size),
                label: String(size),
              }))}
              value={String(pageSize)}
              onChange={(size) => {
                setPageSize(Number(size));
                setPage(1);
              }}
            />
            <Text
              disableTranslation
              style={[
                sheetStyles.perPageLabel,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {i18n.t(translateKey(en.common.perPage, "common.perPage"))}
            </Text>
          </View>
        </View>
      </View>

      <View style={sheetStyles.actions}>
        <View style={sheetStyles.action}>
          <Button
            title={i18n.t(translateKey(en.common.resetAll, "common.resetAll"))}
            mode={buttonMode.OUTLINE}
            textColor={colors.primary}
            onPress={resetAll}
            style={{ marginBottom: 0, borderColor: colors.outlineVariant }}
            contentStyle={sheetStyles.actionContent}
            labelStyle={sheetStyles.actionLabel}
          />
        </View>
        <View style={sheetStyles.action}>
          <Button
            title={`${i18n.t(
              translateKey(en.common.applyFilters, "common.applyFilters"),
            )}${activeCount ? ` (${activeCount})` : ""}`}
            mode={buttonMode.CONTAINED}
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
            style={{ marginBottom: 0 }}
            contentStyle={sheetStyles.actionContent}
            labelStyle={sheetStyles.actionLabel}
          />
        </View>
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
    /** Non-collapsible only: search and filter button on one row, with a small count line. */
    compactToolbar?: boolean;
    /** Compact toolbar only: hide the "N show · N total" line. */
    hideCountSummary?: boolean;
    /** Space between list rows (default 8). */
    itemGap?: number;
    /** Show only the search field: no title, summary, filters or collapse. */
    searchOnly?: boolean;
    /** Embedded only: cap the list at this height and scroll it, keeping search pinned. */
    listMaxHeight?: number;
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
    /** `index`/`count` locate the item among the visible items (for grouped rows). */
    renderItem?: (item: TItem, index: number, count: number) => ReactNode;
    headerActions?: ReactNode;
    toolbarActions?: ReactNode;
    /** Collapsible only: render toolbarActions above the search row. */
    toolbarActionsFirst?: boolean;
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
  compactToolbar = false,
  hideCountSummary = false,
  itemGap = 8,
  searchOnly = false,
  listMaxHeight,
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
  toolbarActionsFirst = false,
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
          style={{
            color: colors.onSurface,
            fontSize: scale(15),
            fontFamily: "PlusJakartaSansBold",
          }}
        >
          {filterSheetTitle}
        </Text>
      ),
      snapPoints: filterGroups?.length ? ["85%"] : "auto",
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
          : () => (
              <Search
                size={compactToolbar ? 16 : 19}
                color={colors.onSurfaceVariant}
              />
            )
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
  const searchOptions = searchOnly ? (
    <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
      {searchField}
    </View>
  ) : collapsible ? (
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
          {toolbarActionsFirst ? toolbarActions : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <View style={{ flex: 1 }}>{searchField}</View>
            {filterButton}
          </View>
          {toolbarActionsFirst ? null : toolbarActions}
        </View>
      ) : null}
    </View>
  ) : compactToolbar ? (
    <View
      style={{
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 8,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <View style={{ flex: 1 }}>{searchField}</View>
        {filterButton}
        {headerActions}
      </View>
      {countSummary && !hideCountSummary ? (
        <View style={{ paddingHorizontal: 2 }}>{countSummary}</View>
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
      {!searchOnly && !collapsible && toolbarActions ? (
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
          <ScrollView
            scrollEnabled={listMaxHeight !== undefined}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={
              listMaxHeight !== undefined
                ? { maxHeight: listMaxHeight }
                : undefined
            }
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: listMaxHeight !== undefined ? 8 : 24,
              gap: 8,
            }}
          >
            {visibleItems.length ? (
              visibleItems.map((item, index) => (
                <View key={item.id}>
                  {renderItem ? (
                    renderItem(item, index, visibleItems.length)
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
          </ScrollView>
        ) : (
          <FlatList
            data={visibleItems}
            renderItem={({ item, index }) =>
              renderItem ? (
                renderItem(item, index, visibleItems.length)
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
              gap: itemGap,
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
