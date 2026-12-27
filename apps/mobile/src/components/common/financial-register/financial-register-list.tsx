import {
  SearchableFilterListScreen,
  type WorkspaceMemberFilterOption,
} from "@/src/components/common/workspace-members";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { Text } from "@/src/components/ui/text";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Copy,
  Pencil,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react-native";
import { IconTile, toneColors } from "@/src/components/ui/design-kit";
import { scale } from "react-native-size-matters";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import * as Clipboard from "expo-clipboard";
import type { FinancialDirection, FinancialRegisterEntry } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";
import { formatDateTime } from "@/src/components/edir/contributions/types";
import { EvidencePreview } from "@/src/components/edir/contributions/evidence-preview";
import Toast from "@/src/utils/toast";
import { getErrorMessage } from "@/src/utils/error-message";

const categoryLabels: Record<string, string> = {
  DONATION: translateKey(en.edir.amountsettings.donation),
  GRANT: translateKey(en.edir.financialregister.grant),
  OTHER_INCOME: translateKey(en.edir.financialregister.otherIncome),
  CONTRIBUTION: translateKey(en.edir.contributions.regularContribution),
  PENALTY: translateKey(en.edir.financialregister.penalty),
  ACCIDENT: translateKey(en.edir.amountsettings.accidentRelated),
  EVENT: translateKey(en.edir.amountsettings.event),
  OTHER: translateKey(en.edir.financialregister.otherCategory),
  BENEFIT_SUPPORT: translateKey(en.edir.financialregister.memberSupport),
  MEETING: translateKey(en.edir.financialregister.meeting),
  OPERATIONS: translateKey(en.edir.financialregister.operations),
  OTHER_EXPENSE: translateKey(en.edir.financialregister.otherExpense),
};

function categoryLabel(value: string) {
  const translation = categoryLabels[value];
  return translation ? i18n.t(translation) : value.replaceAll("_", " ");
}

function amount(value: string, currency: string) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return value;
  const [, sign = "", integer = "0", decimal = ""] = match;
  let minorUnits =
    BigInt(integer) * 100n + BigInt(decimal.slice(0, 2).padEnd(2, "0") || "0");
  if (decimal[2] && decimal[2] >= "5") minorUnits += 1n;
  const whole = minorUnits / 100n;
  const fraction = String(minorUnits % 100n).padStart(2, "0");
  const locale = i18n.resolvedLanguage?.startsWith("am") ? "am-ET" : "en-ET";
  const digitFormatter = new Intl.NumberFormat(locale, {
    useGrouping: false,
    maximumFractionDigits: 0,
  });
  const groupingParts = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
  }).formatToParts(1234567890123);
  const integerGroupLengths = groupingParts
    .filter((part) => part.type === "integer")
    .map((part) => Array.from(part.value).length);
  const primaryGroupSize =
    integerGroupLengths[integerGroupLengths.length - 1] ?? 3;
  const secondaryGroupSize =
    integerGroupLengths[integerGroupLengths.length - 2] ?? primaryGroupSize;
  const groupSeparator =
    groupingParts.find((part) => part.type === "group")?.value ?? "";
  let remainingInteger = whole.toString();
  let groupSize = primaryGroupSize;
  const integerGroups: string[] = [];
  while (remainingInteger.length > groupSize) {
    integerGroups.unshift(remainingInteger.slice(-groupSize));
    remainingInteger = remainingInteger.slice(0, -groupSize);
    groupSize = secondaryGroupSize;
  }
  integerGroups.unshift(remainingInteger);
  const localizedInteger = integerGroups
    .map((group) =>
      Array.from(group, (digit) => digitFormatter.format(Number(digit))).join(
        "",
      ),
    )
    .join(groupSeparator);
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency || "ETB",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  let integerReplaced = false;
  return formatter
    .formatToParts(sign === "-" ? -1.23 : 1.23)
    .map((part) => {
      if (part.type === "integer" && !integerReplaced) {
        integerReplaced = true;
        return localizedInteger;
      }
      if (part.type === "fraction") {
        return Array.from(fraction, (digit) =>
          digitFormatter.format(Number(digit)),
        ).join("");
      }
      return part.value;
    })
    .join("");
}

async function copyTransactionReference(reference: string) {
  try {
    await Clipboard.setStringAsync(reference);
    Toast.show({
      type: "success",
      text1: translateKey(en.common.copiedToClipboard),
    });
  } catch (error) {
    Toast.show({
      type: "error",
      text1: translateKey(en.common.couldNotCopyToClipboard),
      text2: getErrorMessage(error, translateKey(en.common.somethingWentWrong)),
    });
  }
}

function paymentMethodLabel(value: string) {
  const key =
    value === "CASH"
      ? en.edir.contributions.cash
      : value === "MOBILE_TRANSFER"
        ? en.edir.contributions.mobileTransfer
        : value === "BRANCH_TRANSFER"
          ? en.edir.contributions.branchTransfer
          : undefined;
  return key ? i18n.t(translateKey(key)) : value.replaceAll("_", " ");
}

function sourceLabel(value: FinancialRegisterEntry["source"]) {
  const key =
    value === "MEMBER_PAYMENT"
      ? en.edir.financialregister.recordedMemberPayment
      : value === "BENEFIT_SUPPORT"
        ? en.edir.financialregister.cashSupportDelivered
        : en.edir.financialregister.manualEntry;
  return i18n.t(translateKey(key));
}

function EntryCard({
  entry,
  direction,
  onPress,
  first = false,
  last = false,
}: {
  entry: FinancialRegisterEntry;
  direction: FinancialDirection;
  onPress: () => void;
  first?: boolean;
  last?: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const income = direction === "INCOME";
  const tone = toneColors(theme, income ? "success" : "danger");
  const Icon = income ? ArrowDownLeft : ArrowUpRight;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={i18n.t(
        translateKey(en.edir.financialregister.viewEntryDetailsFor),
        { value0: entry.title },
      )}
      onPress={onPress}
      android_ripple={{ color: colors.outlineVariant }}
      style={[
        listStyles.entry,
        first && listStyles.entryFirst,
        last && listStyles.entryLast,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={[listStyles.entryIcon, { backgroundColor: tone.bg }]}>
        <Icon size={17} color={tone.fg} />
      </View>
      <View style={listStyles.entryCopy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[listStyles.entryTitle, { color: colors.onSurface }]}
        >
          {entry.title}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[listStyles.entryMeta, { color: colors.onSurfaceVariant }]}
        >
          {categoryLabel(entry.category)}
        </Text>
      </View>
      <Text
        disableTranslation
        style={[listStyles.entryAmount, { color: tone.fg }]}
      >
        {income ? "+" : "−"}
        {amount(entry.amount, entry.currency)}
      </Text>
    </Pressable>
  );
}

function TransactionDetails({
  entry,
  direction,
  tenantId,
  onEdit,
  onDelete,
}: {
  entry: FinancialRegisterEntry;
  direction: FinancialDirection;
  tenantId: string;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const { colors } = useTheme();
  // Type, amount and category are already in the sheet's summary header.
  const fields: { label: string; value: string; copyable?: boolean }[] = [
    {
      label: translateKey(en.edir.financialregister.dateAndTime),
      value: formatDateTime(entry.date),
    },
    {
      label: translateKey(en.edir.financialregister.source),
      value: sourceLabel(entry.source),
    },
    ...(entry.paymentMethod
      ? [
          {
            label: translateKey(en.edir.financialregister.paymentMethod),
            value: paymentMethodLabel(entry.paymentMethod),
          },
        ]
      : []),
    {
      label: translateKey(en.edir.financialregister.description),
      value: entry.title,
    },
    ...(entry.reference
      ? [
          {
            label: translateKey(en.edir.financialregister.reference),
            value: entry.reference,
            copyable: true,
          },
        ]
      : []),
    ...(entry.status
      ? [
          {
            label: translateKey(en.common.status),
            value: entry.status.replaceAll("_", " "),
          },
        ]
      : []),
  ];

  const theme = useTheme();
  const income = direction === "INCOME";
  const tone = toneColors(theme, income ? "success" : "danger");
  const rows = [
    ...fields,
    ...(entry.evidenceFileId
      ? [
          {
            label: translateKey(en.edir.financialregister.evidence),
            value: i18n.t(translateKey(en.evidence.documentAttached)),
          },
        ]
      : []),
  ];
  return (
    <View style={detailStyles.sheet}>
      <View style={[detailStyles.hero, { backgroundColor: tone.bg }]}>
        <Text
          disableTranslation
          style={[detailStyles.heroLabel, { color: tone.fg }]}
        >
          {categoryLabel(entry.category)}
        </Text>
        <Text
          disableTranslation
          style={[detailStyles.heroValue, { color: tone.fg }]}
        >
          {income ? "+" : "−"}
          {amount(entry.amount, entry.currency)}
        </Text>
      </View>
      <View
        style={[
          detailStyles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        {rows.map((field, index) => (
          <View
            key={field.label}
            style={[
              detailStyles.row,
              index > 0 && {
                borderTopWidth: 1,
                borderTopColor: colors.outlineVariant,
              },
            ]}
          >
            <Text
              disableTranslation
              numberOfLines={1}
              style={[detailStyles.label, { color: colors.onSurfaceVariant }]}
            >
              {i18n.t(field.label)}
            </Text>
            <View style={detailStyles.valueWrap}>
              <Text
                disableTranslation
                style={[detailStyles.value, { color: colors.onSurface }]}
              >
                {field.value}
              </Text>
              {"copyable" in field && field.copyable ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={i18n.t(
                    translateKey(en.common.copyTransactionReference),
                  )}
                  onPress={() => void copyTransactionReference(field.value)}
                  hitSlop={8}
                >
                  <Copy size={14} color={colors.primary} />
                </Pressable>
              ) : null}
            </View>
          </View>
        ))}
      </View>
      {entry.evidenceFileId ? (
        <EvidencePreview
          tenantId={tenantId}
          fileId={entry.evidenceFileId}
          filename={entry.evidenceFilename}
        />
      ) : null}
      {onEdit || onDelete ? (
        <View style={detailStyles.actions}>
          {onDelete ? (
            <Pressable
              accessibilityRole="button"
              onPress={onDelete}
              style={[
                detailStyles.action,
                { borderColor: toneColors(theme, "danger").fg },
              ]}
            >
              <Trash2 size={16} color={toneColors(theme, "danger").fg} />
              <Text
                disableTranslation
                style={[
                  detailStyles.actionText,
                  { color: toneColors(theme, "danger").fg },
                ]}
              >
                {i18n.t(translateKey(en.edir.financialregister.deleteEntry))}
              </Text>
            </Pressable>
          ) : null}
          {onEdit ? (
            <Pressable
              accessibilityRole="button"
              onPress={onEdit}
              style={[
                detailStyles.action,
                {
                  borderColor: colors.primary,
                  backgroundColor: colors.primary,
                },
              ]}
            >
              <Pencil size={16} color={colors.onPrimary} />
              <Text
                disableTranslation
                style={[detailStyles.actionText, { color: colors.onPrimary }]}
              >
                {i18n.t(translateKey(en.edir.financialregister.editEntry))}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const detailStyles = StyleSheet.create({
  actions: { flexDirection: "row", gap: 8, marginTop: 2 },
  action: {
    flex: 1,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  actionText: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  sheet: { gap: 10, paddingHorizontal: 4, paddingBottom: 16 },
  hero: {
    alignItems: "center",
    gap: 2,
    borderRadius: 16,
    paddingVertical: 12,
  },
  heroLabel: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansMedium" },
  heroValue: { fontSize: scale(19), fontFamily: "PlusJakartaSansBold" },
  card: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 9,
  },
  label: { flexShrink: 0, maxWidth: "45%", fontSize: scale(11) },
  valueWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 6,
  },
  value: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});

export function FinancialRegisterList({
  tenantId,
  direction,
  entries,
  total,
  currency,
  loading,
  refreshing = false,
  error,
  onRefresh,
  onRetry,
  totalCaption,
  onEditEntry,
  onDeleteEntry,
}: {
  /** Offered in the details sheet for MANUAL entries only. */
  onEditEntry?: (entry: FinancialRegisterEntry) => void;
  onDeleteEntry?: (entry: FinancialRegisterEntry) => void;
  /** Shown after the total's label, e.g. the cycle name. */
  totalCaption?: string;
  tenantId: string;
  direction: FinancialDirection;
  entries: FinancialRegisterEntry[];
  total: string;
  currency: string;
  loading: boolean;
  refreshing?: boolean;
  error?: string;
  onRefresh?: () => void;
  onRetry?: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const totalTone = toneColors(
    theme,
    direction === "INCOME" ? "success" : "danger",
  );
  const { t } = useTranslation();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const categories = useMemo(
    () =>
      [...new Set(entries.map((entry) => entry.category))]
        .sort()
        .map<WorkspaceMemberFilterOption>((category) => ({
          value: category,
          label: categoryLabel(category),
        })),
    [entries],
  );
  const title =
    direction === "INCOME"
      ? t(translateKey(en.edir.financialregister.income))
      : t(translateKey(en.edir.financialregister.expenses));

  return (
    <View className="flex-1">
      <View
        style={[
          listStyles.total,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <View style={listStyles.totalCopy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[listStyles.totalLabel, { color: colors.onSurfaceVariant }]}
          >
            {i18n.t(translateKey(en.edir.financialregister.registerTotal), {
              value0: title.toLocaleLowerCase(),
            })}
            {totalCaption ? ` · ${totalCaption}` : ""}
          </Text>
          {loading ? (
            <ActivityIndicator
              color={totalTone.fg}
              style={{ alignSelf: "flex-start" }}
            />
          ) : (
            <Text
              disableTranslation
              numberOfLines={1}
              style={[listStyles.totalValue, { color: totalTone.fg }]}
            >
              {error ? "—" : amount(total, currency)}
            </Text>
          )}
        </View>
        <IconTile
          icon={direction === "INCOME" ? TrendingUp : TrendingDown}
          tone={direction === "INCOME" ? "success" : "danger"}
          size={38}
        />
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
        collapsible={false}
        compactToolbar
        itemGap={0}
        title={i18n.t(
          translateKey(
            direction === "INCOME"
              ? en.edir.financialregister.incomeRegister
              : en.edir.financialregister.expenseRegister,
          ),
        )}
        itemLabel={
          direction === "INCOME"
            ? i18n.t(translateKey(en.edir.financialregister.income))
            : i18n.t(translateKey(en.edir.financialregister.expenses))
        }
        searchPlaceholder={i18n.t(
          translateKey(
            direction === "INCOME"
              ? en.edir.financialregister.searchIncomeEntries
              : en.edir.financialregister.searchExpenseEntries,
          ),
        )}
        searchAccessibilityLabel={i18n.t(
          translateKey(
            direction === "INCOME"
              ? en.edir.financialregister.searchIncomeEntries
              : en.edir.financialregister.searchExpenseEntries,
          ),
        )}
        searchPromptTitle={i18n.t(
          translateKey(
            direction === "INCOME"
              ? en.edir.financialregister.searchIncomeEntries
              : en.edir.financialregister.searchExpenseEntries,
          ),
        )}
        searchLoadingMessage={i18n.t(
          translateKey(en.edir.financialregister.searchingRegister),
        )}
        searchPromptDescription={i18n.t(
          translateKey(
            en.edir.financialregister
              .searchByCategoryDescriptionDateOrReference,
          ),
        )}
        filterLabel={i18n.t(translateKey(en.edir.financialregister.category))}
        filterSheetTitle={i18n.t(
          translateKey(en.edir.financialregister.filterEntriesByCategory),
        )}
        filterOptions={categories}
        allFilterValue="ALL"
        allFilterLabel={i18n.t(
          translateKey(en.edir.financialregister.allCategories),
        )}
        emptyTitle={i18n.t(
          translateKey(
            direction === "INCOME"
              ? en.edir.financialregister.noIncomeEntries
              : en.edir.financialregister.noExpenseEntries,
          ),
        )}
        emptyMessage={i18n.t(
          translateKey(
            direction === "INCOME"
              ? en.edir.financialregister.newIncomeEntriesWillAppearHere
              : en.edir.financialregister.newExpenseEntriesWillAppearHere,
          ),
        )}
        noResultsMessage={i18n.t(
          translateKey(en.edir.financialregister.noEntriesMatchFilters),
          { value0: title.toLocaleLowerCase() },
        )}
        loading={loading}
        refreshing={refreshing}
        onRefresh={onRefresh}
        error={error}
        onRetry={onRetry}
        searchTextForItem={(entry) =>
          [
            entry.title,
            categoryLabel(entry.category),
            entry.date,
            entry.reference,
            entry.status,
            entry.searchText,
          ]
            .filter(Boolean)
            .join(" ")
        }
        matchesFilter={(entry, filter) => entry.category === filter}
        renderItem={(entry, index, count) => (
          <EntryCard
            entry={entry}
            first={index === 0}
            last={index === count - 1}
            direction={direction}
            onPress={() =>
              openBottomSheet({
                title: <Text disableTranslation>{entry.title}</Text>,
                snapPoints: "auto",
                children: (
                  <TransactionDetails
                    entry={entry}
                    direction={direction}
                    tenantId={tenantId}
                    onEdit={
                      onEditEntry && entry.source === "MANUAL"
                        ? () => onEditEntry(entry)
                        : undefined
                    }
                    onDelete={
                      onDeleteEntry && entry.source === "MANUAL"
                        ? () => onDeleteEntry(entry)
                        : undefined
                    }
                  />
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

const listStyles = StyleSheet.create({
  total: {
    marginHorizontal: 16,
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  totalCopy: { flex: 1, minWidth: 0, gap: 2 },
  totalLabel: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansMedium" },
  totalValue: { fontSize: scale(18), fontFamily: "PlusJakartaSansBold" },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    marginTop: -1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    overflow: "hidden",
  },
  entryFirst: { borderTopLeftRadius: 14, borderTopRightRadius: 14 },
  entryLast: { borderBottomLeftRadius: 14, borderBottomRightRadius: 14 },
  entryIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  entryCopy: { flex: 1, minWidth: 0, gap: 2 },
  entryTitle: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansSemiBold" },
  entryMeta: { fontSize: scale(10.5) },
  entryAmount: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
});
