import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import Toast from "@/src/utils/toast";
import { CalendarPlus } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button, useTheme } from "react-native-paper";
import type { AvailableActions } from "../../../../../../packages/contracts/src/edir";
import {
  generateNextContribution,
  useContributions,
  useInvalidateContributions,
  type ContributionScope,
} from "./contribution-data";
import { openContributionPeriod } from "./contribution-routes";
import { PeriodCard } from "./period-card";
import {
  formatDate,
  intervalName,
  periodTotals,
  type ContributionPeriod,
} from "./types";

type PeriodItem = {
  id: string;
  name: string;
  details: string;
  searchText: string;
  period: ContributionPeriod;
  totals: ReturnType<typeof periodTotals>;
};

// Contribution tab: scheduled contribution periods, newest first.
export function ContributionPeriodsScreen({
  scope,
  actions,
}: {
  scope: ContributionScope;
  actions: AvailableActions | null;
}) {
  const { colors } = useTheme();
  const canRead = Boolean(scope.workspaceId) && actions?.readContributions === true;
  const canGenerate = actions?.configureContributionSchedule === true;
  const contributions = useContributions(scope, canRead);
  const invalidate = useInvalidateContributions(scope);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [generating, setGenerating] = useState(false);
  const { periods, pending } = contributions.index;

  const items = useMemo<PeriodItem[]>(
    () =>
      periods.map((period) => ({
        id: period.id,
        name: formatDate(period.dueDate),
        details: intervalName(period.interval, period.customIntervalDays) ?? "",
        searchText: [period.dueDate, period.periodStart, period.periodEnd]
          .filter(Boolean)
          .join(" "),
        period,
        totals: periodTotals(period, pending),
      })),
    [pending, periods],
  );
  const dateOptions = useMemo(
    () =>
      periods.map((period) => ({
        value: period.dueDate,
        label: formatDate(period.dueDate),
      })),
    [periods],
  );

  async function generate() {
    setGenerating(true);
    try {
      const result = await generateNextContribution(scope);
      const count = result?.createdCount ?? 0;
      Toast.show({
        type: "success",
        text1: `${count} member contribution${count === 1 ? " was" : "s were"} generated`,
        text2: `For ${result?.periodStart ? formatDate(result.periodStart) : "the next collection date"}.`,
      });
      await invalidate();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setGenerating(false);
    }
  }

  if (!canRead) {
    return (
      <WorkspaceMessage
        title="Contributions unavailable"
        description="You do not have permission to view contributions."
      />
    );
  }

  return (
    <View style={styles.screen}>
      {canGenerate ? (
        <View style={styles.toolbar}>
          <Button
            mode="contained-tonal"
            onPress={() => void generate()}
            loading={generating}
            disabled={generating}
            icon={({ size, color }) => <CalendarPlus size={size} color={color} />}
            textColor={colors.onSecondaryContainer}
          >
            Generate next contribution early
          </Button>
        </View>
      ) : null}
      <SearchableFilterListScreen<PeriodItem>
        items={items}
        totalCount={items.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        defaultPageSize={10}
        clientSidePagination
        title="Contribution periods"
        itemLabel="periods"
        searchPlaceholder="Search by collected date"
        searchAccessibilityLabel="Search contribution periods"
        searchPromptTitle="Search contribution periods"
        searchPromptDescription="Search by date, or open Filters to choose a collected date."
        searchPromptIcon="search"
        filterLabel="Collected date"
        filterSheetTitle="Filter by collected date"
        filterOptions={dateOptions}
        allFilterValue="ALL"
        allFilterLabel="All collected dates"
        pageSizeLabel="Periods per page"
        clearSearchAccessibilityLabel="Clear period search"
        matchesFilter={(item, value) => item.period.dueDate === value}
        emptyTitle="No contributions recorded"
        emptyMessage="Scheduled contributions will appear as collection dates arrive."
        noResultsMessage="No contribution periods match these filters."
        loading={contributions.isLoading}
        error={contributions.error ? "We couldn't load the contribution register." : undefined}
        onRetry={() => void contributions.refetch()}
        renderItem={(item) => (
          <PeriodCard
            period={item.period}
            collected={item.totals.collected}
            expected={item.totals.expected}
            paidCount={item.totals.paidCount}
            onPress={() => openContributionPeriod(item.id)}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  toolbar: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
});
