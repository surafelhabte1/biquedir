import { SearchableFilterListScreen } from "@/src/components/common/workspace-members";
import { Index as Loading } from "@/src/components/common/loading";
import { Text } from "@/src/components/ui/text";
import { WorkspaceMessage } from "@/src/components/common/workspace-components";
import Toast from "@/src/utils/toast";
import {
  CalendarArrowDown,
  FastForward,
  type LucideIcon,
} from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import { useTheme } from "react-native-paper";
import type { AvailableActions } from "../../../../../../packages/contracts/src/edir";
import {
  generateNextContribution,
  useContributions,
  useInvalidateContributions,
  type ContributionScope,
} from "./contribution-data";
import {
  openAdvanceContributionPayment,
  openContributionPeriod,
} from "./contribution-routes";
import { PeriodCard } from "./period-card";
import {
  formatDate,
  intervalName,
  periodTotals,
  type ContributionPeriod,
} from "./types";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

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
  const canRead =
    Boolean(scope.workspaceId) && actions?.readContributions === true;
  const canGenerate = actions?.configureContributionSchedule === true;
  const contributions = useContributions(scope, canRead);
  const invalidate = useInvalidateContributions(scope);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [generating, setGenerating] = useState(false);
  const {
    periods,
    pending,
    nextContributionDate,
    nextContributionBlockedBySubscription,
  } = contributions.index;
  const canCollectAdvance =
    actions?.recordContributions === true &&
    nextContributionBlockedBySubscription &&
    Boolean(nextContributionDate);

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
        text1: `${count} ${translateKey(en.common.member)} ${translateKey(en.common.contribution)}${count === 1 ? translateKey(en.common.was) : translateKey(en.common.were)} ${translateKey(en.common.generated)}.`,
        text2: i18n.t(translateKey(en.edir.forValue), {
          value0: result?.periodStart
            ? formatDate(result.periodStart)
            : translateKey(en.edir.contributions.theNextCollectionDate),
        }),
      });
      await invalidate();
    } catch {
      // apiRequest's interceptor already surfaces the error toast.
    } finally {
      setGenerating(false);
    }
  }

  const actionButtons: {
    key: string;
    label: string;
    icon: LucideIcon;
    onPress: () => void;
  }[] = [
    ...(canGenerate
      ? [
          {
            key: "generate",
            label: i18n.t(
              translateKey(en.edir.contributions.generateNextEarly),
            ),
            icon: FastForward,
            onPress: () => void generate(),
          },
        ]
      : []),
    ...(canCollectAdvance
      ? [
          {
            key: "collect-in-advance",
            label: i18n.t(translateKey(en.edir.contributions.collectInAdvance)),
            icon: CalendarArrowDown,
            onPress: openAdvanceContributionPayment,
          },
        ]
      : []),
  ];

  const actionRow = actionButtons.length ? (
    <View style={styles.actions}>
      {actionButtons.map((action) => {
        const Icon = action.icon;
        return (
          <Pressable
            key={action.key}
            accessibilityRole="button"
            onPress={action.onPress}
            disabled={generating}
            style={[
              styles.action,
              {
                backgroundColor: colors.surface,
                borderColor: colors.outlineVariant,
                opacity: generating ? 0.6 : 1,
              },
            ]}
          >
            <Icon size={18} color={colors.primary} />
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.actionText, { color: colors.onSurface }]}
            >
              {action.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  ) : null;

  if (!canRead) {
    return (
      <WorkspaceMessage
        title={translateKey(en.edir.contributions.contributionsUnavailable)}
        description={translateKey(
          en.edir.contributions.youDoNotHavePermissionToViewContributions,
        )}
      />
    );
  }

  if (contributions.isLoading) {
    return (
      <View style={styles.screen}>
        <Loading
          showLoadingSpin
          loadingText={translateKey(en.edir.contributions.loadingContributions)}
          spinnerSize="large"
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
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
        title={translateKey(en.edir.contributions.contributionPeriods)}
        itemLabel={translateKey(en.edir.periods)}
        searchPlaceholder={translateKey(
          en.edir.contributions.searchByCollectedDate,
        )}
        searchAccessibilityLabel={translateKey(
          en.edir.contributions.searchContributionPeriods,
        )}
        searchPromptTitle={translateKey(
          en.edir.contributions.searchContributionPeriods,
        )}
        searchPromptDescription={translateKey(
          en.edir.contributions.searchByDateOrOpenFiltersToChooseACollectedDate,
        )}
        searchPromptIcon="search"
        filterLabel={translateKey(en.edir.contributions.collectedDate)}
        filterSheetTitle={translateKey(
          en.edir.contributions.filterByCollectedDate,
        )}
        filterOptions={dateOptions}
        allFilterValue="ALL"
        allFilterLabel={translateKey(en.edir.contributions.allCollectedDates)}
        pageSizeLabel={translateKey(en.edir.contributions.periodsPerPage)}
        clearSearchAccessibilityLabel={translateKey(
          en.edir.contributions.clearPeriodSearch,
        )}
        toolbarActions={actionRow}
        toolbarActionsFirst
        matchesFilter={(item, value) => item.period.dueDate === value}
        emptyTitle={translateKey(en.edir.contributions.noContributionsRecorded)}
        emptyMessage={translateKey(
          en.edir.contributions
            .scheduledContributionsWillAppearAsCollectionDatesArrive,
        )}
        noResultsMessage={translateKey(
          en.edir.contributions.noContributionPeriodsMatchTheseFilters,
        )}
        loading={contributions.isLoading}
        refreshing={contributions.isRefetching}
        onRefresh={() => void contributions.refetch()}
        error={
          contributions.error
            ? translateKey(
                en.edir.contributions.weCouldntLoadTheContributionRegister,
              )
            : undefined
        }
        onRetry={() => void contributions.refetch()}
        renderItem={(item) => (
          <PeriodCard
            period={item.period}
            collected={item.totals.collected}
            expected={item.totals.expected}
            paidCount={item.totals.paidCount}
            current={item.id === items[0]?.id}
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
  actions: {
    flexDirection: "row",
    gap: 8,
  },
  action: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
  },
  actionText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
});
