import {
  SearchableFilterListScreen,
  type WorkspaceMemberFilterOption,
} from "@/src/components/common/workspace-members";
import { InfoRow } from "@/src/components/common/workspace-components";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { ChevronRight, Copy } from "lucide-react-native";
import { useMemo, useState } from "react";
import { View } from "react-native";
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
}: {
  entry: FinancialRegisterEntry;
  direction: FinancialDirection;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={i18n.t(
        translateKey(en.edir.financialregister.viewEntryDetailsFor),
        { value0: entry.title },
      )}
      onPress={onPress}
      className="rounded-lg border p-5"
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.outlineVariant,
      }}
    >
      <View className="flex-row items-center gap-3">
        <View className="min-w-0 flex-1 gap-3">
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
            numberOfLines={1}
            className="text-xs"
            style={{ color: colors.onSurfaceVariant }}
          >
            {categoryLabel(entry.category)} · {formatDateTime(entry.date)}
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
  tenantId,
}: {
  entry: FinancialRegisterEntry;
  direction: FinancialDirection;
  tenantId: string;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const fields: { label: string; value: string; copyable?: boolean }[] = [
    {
      label: translateKey(en.edir.financialregister.transactionType),
      value: t(
        translateKey(
          direction === "INCOME"
            ? en.edir.financialregister.income
            : en.edir.financialregister.expenses,
        ),
      ),
    },
    {
      label: translateKey(en.edir.financialregister.amountEtb),
      value: amount(entry.amount, entry.currency),
    },
    {
      label: translateKey(en.edir.financialregister.category),
      value: categoryLabel(entry.category),
    },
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

  return (
    <View className="px-1 pb-4">
      <View
        className="overflow-hidden rounded-2xl border px-4"
        style={{
          backgroundColor: colors.surface,
          borderColor: colors.outlineVariant,
        }}
      >
        {fields.map((field) => (
          <InfoRow
            key={field.label}
            label={field.label}
            value={field.value}
            rightAccessory={
              field.copyable ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={translateKey(
                    en.common.copyTransactionReference,
                  )}
                  onPress={() => void copyTransactionReference(field.value)}
                  style={{
                    minWidth: 36,
                    minHeight: 36,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Copy size={16} color={colors.primary} />
                </TouchableOpacity>
              ) : undefined
            }
          />
        ))}
        {entry.evidenceFileId ? (
          <>
            <InfoRow
              label={translateKey(en.edir.financialregister.evidence)}
              value={translateKey(en.evidence.documentAttached)}
            />
            <View style={{ paddingBottom: 12 }}>
              <EvidencePreview
                tenantId={tenantId}
                fileId={entry.evidenceFileId}
                filename={entry.evidenceFilename}
              />
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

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
}: {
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
  const { colors } = useTheme();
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
          {i18n.t(translateKey(en.edir.financialregister.registerTotal), {
            value0: title.toLocaleLowerCase(),
          })}
        </Text>
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : error ? (
          <Text
            disableTranslation
            className="text-base"
            style={{ color: colors.onSurfaceVariant }}
          >
            —
          </Text>
        ) : (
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
        )}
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
        collapsible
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
        renderItem={(entry) => (
          <EntryCard
            entry={entry}
            direction={direction}
            onPress={() =>
              openBottomSheet({
                title: <Text disableTranslation>{entry.title}</Text>,
                snapPoints: ["65%"],
                children: (
                  <TransactionDetails
                    entry={entry}
                    direction={direction}
                    tenantId={tenantId}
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
