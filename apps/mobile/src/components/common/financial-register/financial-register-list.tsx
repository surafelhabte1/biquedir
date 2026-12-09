import {
  SearchableFilterListScreen,
  type WorkspaceMemberFilterOption,
} from "@/src/components/common/workspace-members";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { ChevronRight } from "lucide-react-native";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import type { FinancialDirection, FinancialRegisterEntry } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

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
  onPress,
}: {
  entry: FinancialRegisterEntry;
  direction: FinancialDirection;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={`${translateKey(en.ledger.viewTransactionDetailsFor)} ${entry.title}`}
      onPress={onPress}
      className="rounded-lg border p-5"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.outlineVariant,
      }}
    >
      <View className="flex-row items-center gap-3">
        <View className="min-w-0 flex-1 gap-1">
          <Text
            disableTranslation
            numberOfLines={1}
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
            className="text-sm"
            style={{
              color: direction === "INCOME" ? colors.primary : colors.error,
              fontFamily: "PlusJakartaSansSemiBold",
            }}
          >
            {amount(entry.amount, entry.currency)}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.onSurfaceVariant} />
      </View>
    </TouchableOpacity>
  );
}

function TransactionDetails({
  entry,
  direction,
}: {
  entry: FinancialRegisterEntry;
  direction: FinancialDirection;
}) {
  const { colors } = useTheme();
  const fields = [
    {
      label: translateKey(en.common.type),
      value: direction === "INCOME" ? "Income" : "Expense",
    },
    {
      label: translateKey(en.common.amount),
      value: amount(entry.amount, entry.currency),
    },
    { label: translateKey(en.common.category), value: label(entry.category) },
    { label: translateKey(en.common.date), value: dateLabel(entry.date) },
    ...(entry.status
      ? [
          {
            label: translateKey(en.common.status),
            value: label(entry.status),
          },
        ]
      : []),
    ...(entry.details
      ? [{ label: translateKey(en.common.details), value: entry.details }]
      : []),
  ];

  return (
    <View className="gap-3 px-1 pb-4">
      {fields.map((field) => (
        <View
          key={field.label}
          className="flex-row items-start justify-between gap-6 rounded-md p-5"
          style={{ backgroundColor: colors.surfaceVariant }}
        >
          <Text
            disableTranslation
            className="text-sm"
            style={{ color: colors.onSurfaceVariant }}
          >
            {field.label}
          </Text>
          <Text
            disableTranslation
            className="flex-1 text-right text-sm"
            style={{ color: colors.onSurface }}
          >
            {field.value}
          </Text>
        </View>
      ))}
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
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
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
  const title =
    direction === "INCOME"
      ? i18n.t(translateKey(en.common.income))
      : i18n.t(translateKey(en.common.expenses));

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
          {translateKey(en.common.total)} {title.toLocaleLowerCase()}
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
        title={`${title} ${i18n.t(translateKey(en.common.register))}`}
        itemLabel={
          direction === "INCOME"
            ? i18n.t(translateKey(en.common.income))
            : i18n.t(translateKey(en.common.expenses))
        }
        searchPlaceholder={`Search ${title.toLocaleLowerCase()}`}
        searchAccessibilityLabel={`Search ${title.toLocaleLowerCase()}`}
        searchPromptTitle={`Search ${title.toLocaleLowerCase()}`}
        searchPromptDescription={i18n.t(
          translateKey(en.ledger.searchByCategoryDescriptionDateOrReference),
        )}
        filterLabel={i18n.t(translateKey(en.common.category))}
        filterSheetTitle={i18n.t(
          translateKey(en.ledger.filterEntriesByCategory),
        )}
        filterOptions={categories}
        allFilterValue="ALL"
        allFilterLabel={i18n.t(translateKey(en.ledger.allCategories))}
        emptyTitle={`${i18n.t(translateKey(en.common.no))} ${title.toLocaleLowerCase()} ${i18n.t(translateKey(en.common.recorded))}`}
        emptyMessage={i18n.t(translateKey(en.ledger.newEntriesWillAppearHere))}
        noResultsMessage={`${i18n.t(translateKey(en.common.no))} ${title.toLocaleLowerCase()} ${i18n.t(translateKey(en.common.matchTheseFilters))}.`}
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
          <EntryCard
            entry={entry}
            direction={direction}
            onPress={() =>
              openBottomSheet({
                title: <Text disableTranslation>{entry.title}</Text>,
                snapPoints: ["65%"],
                children: (
                  <TransactionDetails entry={entry} direction={direction} />
                ),
                containerStyle: {
                  header: { paddingHorizontal: 10 },
                  body: { paddingHorizontal: 10 },
                },
              })
            }
          />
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
        const title =
          direction === "INCOME"
            ? translateKey(en.common.income)
            : translateKey(en.common.expenses);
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
