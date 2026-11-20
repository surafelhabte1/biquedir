import {
  SearchableFilterListScreen,
  type WorkspaceMemberFilterOption,
} from "@/src/components/common/workspace-members";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import type { FinancialDirection, FinancialRegisterEntry } from "./types";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";

function label(value: string) {
  return value
    .replaceAll("_", " ")
    .toLocaleLowerCase()
    .replace(/\b\w/g, (letter) => letter.toLocaleUpperCase());
}

function amount(value: string, currency: string) {
  const parsed = Number(value);
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency: currency || "ETB",
  }).format(Number.isFinite(parsed) ? parsed : 0);
}

function dateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const options: Intl.DateTimeFormatOptions = {
    dateStyle: "medium",
    timeZone: "Africa/Addis_Ababa",
  };
  if (value.includes("T")) options.timeStyle = "short";
  return new Intl.DateTimeFormat("en-ET", options).format(date);
}

function EntryCard({
  entry,
  direction,
}: {
  entry: FinancialRegisterEntry;
  direction: FinancialDirection;
}) {
  const { colors } = useTheme();
  return (
    <View
      className="rounded-2xl border px-3 py-3.5"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.outlineVariant,
      }}
    >
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1 gap-1">
          <Text
            disableTranslation
            numberOfLines={2}
            className="text-sm"
            style={{
              color: colors.onSurface,
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            {entry.title}
          </Text>
          <Text
            disableTranslation
            className="text-xs"
            style={{ color: colors.onSurfaceVariant }}
          >
            {[label(entry.category), dateLabel(entry.date), entry.details]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          {entry.status ? (
            <Text
              disableTranslation
              className="text-xs"
              style={{ color: colors.onSurfaceVariant }}
            >
              {label(entry.status)}
            </Text>
          ) : null}
        </View>
        <Text
          disableTranslation
          className="text-sm"
          style={{
            color: direction === "INCOME" ? colors.primary : colors.error,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {amount(entry.amount, entry.currency)}
        </Text>
      </View>
    </View>
  );
}

export function FinancialRegisterList({
  direction,
  entries,
  total,
  currency,
  loading,
  error,
  onRetry,
}: {
  direction: FinancialDirection;
  entries: FinancialRegisterEntry[];
  total: string;
  currency: string;
  loading: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  const { colors } = useTheme();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const categories = useMemo(
    () =>
      [...new Set(entries.map((entry) => entry.category))]
        .sort()
        .map<WorkspaceMemberFilterOption>((category) => ({
          value: category,
          label: label(category),
        })),
    [entries],
  );
  const title = direction === "INCOME" ? "Income" : "Expenses";

  return (
    <View className="flex-1 gap-3">
      <View
        className="mx-4 mt-4 flex-row items-center justify-between rounded-2xl border p-4"
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.outlineVariant,
        }}
      >
        <Text
          disableTranslation
          className="text-sm"
          style={{ color: colors.onSurfaceVariant }}
        >
          Total {title.toLocaleLowerCase()}
        </Text>
        <Text
          disableTranslation
          className="text-base"
          style={{
            color: colors.onSurface,
            fontFamily: "PlusJakartaSansSemiBold",
          }}
        >
          {amount(total, currency)}
        </Text>
      </View>
      <SearchableFilterListScreen
        items={entries}
        totalCount={entries.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(nextPageSize) => {
          setPageSize(nextPageSize);
          setPage(1);
        }}
        defaultPageSize={10}
        clientSidePagination
        title={`${title} register`}
        itemLabel={direction === "INCOME" ? "income entries" : "expense entries"}
        searchPlaceholder={`Search ${title.toLocaleLowerCase()}`}
        searchAccessibilityLabel={`Search ${title.toLocaleLowerCase()}`}
        searchPromptTitle={`Search ${title.toLocaleLowerCase()}`}
        searchPromptDescription="Search by category, description, date, or reference."
        filterLabel="Category"
        filterSheetTitle="Filter entries by category"
        filterOptions={categories}
        allFilterValue="ALL"
        allFilterLabel="All categories"
        emptyTitle={`No ${title.toLocaleLowerCase()} recorded`}
        emptyMessage="New entries will appear here."
        noResultsMessage={`No ${title.toLocaleLowerCase()} match these filters.`}
        loading={loading}
        error={error}
        onRetry={onRetry}
        searchTextForItem={(entry) =>
          [
            entry.title,
            entry.category,
            entry.date,
            entry.details,
            entry.status,
            entry.searchText,
          ]
            .filter(Boolean)
            .join(" ")
        }
        matchesFilter={(entry, filter) => entry.category === filter}
        renderItem={(entry) => (
          <EntryCard entry={entry} direction={direction} />
        )}
      />
    </View>
  );
}

export function FinancialDirectionToggle({
  value,
  onChange,
}: {
  value: FinancialDirection;
  onChange: (direction: FinancialDirection) => void;
}) {
  const { colors } = useTheme();
  return (
    <View
      className="mx-4 mt-4 flex-row rounded-xl p-1"
      style={{ backgroundColor: colors.surfaceVariant }}
    >
      {(["INCOME", "EXPENSE"] as const).map((direction) => {
        const selected = direction === value;
        const title = direction === "INCOME" ? "Income" : "Expenses";
        return (
          <TouchableOpacity
            key={direction}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(direction)}
            className="flex-1 items-center rounded-lg px-3 py-2.5"
            style={{
              backgroundColor: selected ? colors.surface : "transparent",
            }}
          >
            <Text
              disableTranslation
              className="text-sm"
              style={{
                color: selected ? colors.primary : colors.onSurfaceVariant,
                fontFamily: selected
                  ? "PlusJakartaSansSemiBold"
                  : "PlusJakartaSansMedium",
              }}
            >
              {title}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
