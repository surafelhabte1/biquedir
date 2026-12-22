import i18n from "@/i18n";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { statusColors as darkStatusColors } from "@/src/themes/dark-theme";
import { statusColors as lightStatusColors } from "@/src/themes/light-theme";
import { OverviewViewToggle } from "@/src/components/common/overview-view-toggle";
import { useOverviewViewStore } from "@/src/store/overview-view.store";
import {
  getEqubOverviewSteps,
  subtractMoneyAmounts,
  type EqubOverviewStepKey,
} from "../../../../../packages/contracts/src/equb";
import { router, type Href } from "expo-router";
import {
  CheckCircle2,
  ChevronRight,
  FileText,
  HandCoins,
  UsersRound,
  Wallet,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { useTheme } from "react-native-paper";
import {
  formatMoney,
  formatStatus,
  InfoRow,
  Metric,
  styles,
  WorkspaceMessage,
} from "./workspace-shared";
import type { EqubWorkspaceDataResult } from "./workspace-data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { scale } from "react-native-size-matters";

type EqubOverviewTab = "collection" | "draw" | "payout";
type MetricItem = {
  label: string;
  value: string;
  hint: string;
  icon: LucideIcon;
};
type OverviewStep = {
  key: EqubOverviewStepKey;
  label: string;
  href?: Href;
  tab?: EqubOverviewTab;
};
type RoundSegment = {
  key: string;
  label: string;
  count: number;
  color: string;
};

const stepDestinations: Record<
  EqubOverviewStepKey,
  Omit<OverviewStep, "key">
> = {
  setup: {
    label: translateKey(en.equb.setup2, "equb.setup2"),
    href: "/equb/setup",
  },
  members: {
    label: translateKey(en.common.members, "common.members"),
    href: "/equb/members",
  },
  bylaws: {
    label: translateKey(en.equb.bylaws, "equb.bylaws"),
    href: "/equb/bylaw",
  },
  collection: {
    label: translateKey(en.common.collection, "common.collection"),
    tab: "collection",
  },
  draw: { label: translateKey(en.common.draw, "common.draw"), tab: "draw" },
  payout: {
    label: translateKey(en.equb.payoutSignatures, "equb.payoutSignatures"),
    tab: "payout",
  },
  reconcile: {
    label: translateKey(en.equb.overviewtsx.reconcileAndClose),
    href: "/equb/reconcile",
  },
};

const ringSize = 96;
const ringCenter = ringSize / 2;
const ringRadius = 36;
const ringStrokeWidth = 10;
const ringCircumference = 2 * Math.PI * ringRadius;

const overviewStyles = StyleSheet.create({
  content: {
    padding: 14,
    paddingBottom: 24,
    gap: 10,
  },
  dashboardHeader: {
    gap: 8,
    marginBottom: 4,
  },
  metricToggleHeader: {
    alignItems: "flex-end",
  },
  metrics: {
    flexDirection: "row",
    gap: 8,
  },
  metricList: {
    gap: 8,
  },
  card: {
    padding: 12,
    borderWidth: 1,
    borderRadius: 12,
    gap: 8,
  },
  cardTitle: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  cardBody: {
    fontSize: scale(11),
    lineHeight: scale(17),
  },
  roundProgress: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  roundChart: {
    width: ringSize,
    height: ringSize,
    alignItems: "center",
    justifyContent: "center",
  },
  roundChartCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  roundTotal: {
    fontSize: scale(18),
    lineHeight: 22,
    fontFamily: "PlusJakartaSansBold",
  },
  roundUnit: {
    fontSize: scale(10),
    lineHeight: 14,
    fontFamily: "PlusJakartaSansMedium",
  },
  roundLegend: {
    flex: 1,
    gap: 7,
  },
  roundLegendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  roundLegendLabel: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
    gap: 6,
  },
  roundLegendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  roundLegendText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansMedium",
  },
  roundLegendValue: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  stepRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  stepLabel: {
    flex: 1,
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  stepBadge: {
    paddingHorizontal: scale(8),
    paddingVertical: scale(3),
    borderRadius: scale(999),
  },
  stepBadgeText: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  stepsComplete: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansMedium",
  },
});

export function EqubOverview({
  data,
  refreshing,
  onRefresh,
  onNavigateToTab,
}: {
  data: EqubWorkspaceDataResult;
  refreshing: boolean;
  onRefresh: () => void;
  onNavigateToTab: (tab: EqubOverviewTab) => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const overviewView = useOverviewViewStore((state) => state.view);
  const { workspace, cycle, overview } = data;

  if (!workspace) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.noEqubWorkspaceYet)}
        description={translateKey(
          en.equb.anAdministratorCanEstablishAnEqubWorkspaceForYourOrganization,
        )}
      />
    );
  }
  if (!cycle || !overview) {
    return (
      <View style={[styles.content, overviewStyles.content]}>
        <View
          style={[
            overviewStyles.card,
            { backgroundColor: colors.surface, borderColor: colors.outline },
          ]}
        >
          <Text
            disableTranslation
            style={[overviewStyles.cardTitle, { color: colors.onSurface }]}
          >
            {translateKey(en.equb.overviewtsx.noCurrentCycle)}
          </Text>
          <Text
            disableTranslation
            style={[overviewStyles.cardBody, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(
              en.equb.overviewtsx
                .thereIsNoActiveOrReadyCycleAvailableForThisWorkspace,
            )}
          </Text>
        </View>
      </View>
    );
  }

  const { participants, contributions, payouts, expenses, income } = overview;
  const expected = Number(contributions.expectedAmount);
  const collected = Number(contributions.collectedAmount);
  const collectionRate =
    Number.isFinite(expected) && Number.isFinite(collected) && expected > 0
      ? Math.min(100, Math.max(0, (collected / expected) * 100))
      : 0;
  const unfulfilledPayouts = Math.max(
    0,
    payouts.authorizedCount - payouts.fulfilledCount,
  );
  const netRevenue = subtractMoneyAmounts(income.amount, expenses.amount);
  const metrics: MetricItem[] = [
    {
      label: translateKey(en.edir.contributions.collected2),
      value: formatMoney(contributions.collectedAmount, undefined),
      hint: i18n.t(translateKey(en.equb.valueOfExpectedContributions), {
        value0: Math.round(collectionRate),
      }),
      icon: Wallet,
    },
    {
      label: translateKey(en.common.members, "common.members"),
      value: participants.people.toLocaleString(),
      hint: i18n.t(translateKey(en.equb.valueActivePositions), {
        value0: participants.positions.toLocaleString(),
      }),
      icon: UsersRound,
    },
    {
      label: translateKey(en.equb.overviewtsx.outstandingContributions),
      value: formatMoney(contributions.outstandingAmount, undefined),
      hint: i18n.t(translateKey(en.equb.valueOverdue), {
        value0: contributions.missedCount.toLocaleString(),
      }),
      icon: FileText,
    },
    {
      label: translateKey(en.equb.overviewtsx.paidOut),
      value: formatMoney(payouts.fulfilledAmount, undefined),
      hint: i18n.t(translateKey(en.equb.valueFulfilledValueRemaining), {
        value0: payouts.fulfilledCount.toLocaleString(),
        value1: unfulfilledPayouts.toLocaleString(),
      }),
      icon: HandCoins,
    },
    {
      label: translateKey(en.equb.overviewtsx.totalIncome),
      value: formatMoney(income.amount, undefined),
      hint: i18n.t(translateKey(en.equb.valueRecorded), {
        value0: income.count.toLocaleString(),
      }),
      icon: Wallet,
    },
    {
      label: translateKey(en.equb.overviewtsx.totalExpense),
      value: formatMoney(expenses.amount, undefined),
      hint: i18n.t(translateKey(en.equb.valueRecorded), {
        value0: expenses.count.toLocaleString(),
      }),
      icon: FileText,
    },
    {
      label: translateKey(en.equb.overviewtsx.netRevenue),
      value: formatMoney(netRevenue, undefined),
      hint: translateKey(en.equb.overviewtsx.totalIncomeLessTotalExpense),
      icon: CheckCircle2,
    },
  ];
  const metricRows = Array.from(
    { length: Math.ceil(metrics.length / 2) },
    (_, index) => metrics.slice(index * 2, index * 2 + 2),
  );
  const statusPalette = theme.dark ? darkStatusColors : lightStatusColors;
  const roundSegments: RoundSegment[] = [
    {
      key: "awaitingSignature",
      label: translateKey(en.equb.awaiting),
      count: overview.roundProgress.awaitingSignature,
      color: statusPalette.warning.textColor,
    },
    {
      key: "finished",
      label: translateKey(en.equb.finished, "equb.finished"),
      count: overview.roundProgress.finished,
      color: statusPalette.success.textColor,
    },
    {
      key: "remaining",
      label: translateKey(en.common.remaining, "common.remaining"),
      count: overview.roundProgress.remaining,
      color: statusPalette.neutral.textColor,
    },
  ];
  let ringOffset = 0;
  const roundArcs = roundSegments.map((segment) => {
    const length =
      overview.roundProgress.total > 0
        ? (segment.count / overview.roundProgress.total) * ringCircumference
        : 0;
    const arc = { ...segment, length, offset: ringOffset };
    ringOffset += length;
    return arc;
  });
  const flowSteps: OverviewStep[] = getEqubOverviewSteps(overview)
    .filter((step) => !step.done)
    .slice(0, 4)
    .map(({ key }) => ({ key, ...stepDestinations[key] }));

  const navigateToStep = (step: OverviewStep) => {
    if (step.tab) {
      onNavigateToTab(step.tab);
    } else if (step.href) {
      router.push(step.href);
    }
  };
  const reconciliationStatus = overview.reconciliation.latestStatus;
  const reconciliationSummary = reconciliationStatus
    ? `${formatStatus(reconciliationStatus)}${
        overview.reconciliation.discrepancyAmount
          ? ` · ${formatMoney(overview.reconciliation.discrepancyAmount, undefined)} discrepancy`
          : ""
      }`
    : undefined;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, overviewStyles.content]}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
    >
      <View style={overviewStyles.dashboardHeader}>
        <View style={overviewStyles.metricToggleHeader}>
          <OverviewViewToggle />
        </View>
        {overviewView === "grid" ? (
          metricRows.map((row, rowIndex) => (
            <View key={`metric-row-${rowIndex}`} style={overviewStyles.metrics}>
              {row.map((metric) => (
                <Metric key={metric.label} {...metric} compact />
              ))}
            </View>
          ))
        ) : (
          <View style={overviewStyles.metricList}>
            {metrics.map((metric) => (
              <Metric key={metric.label} {...metric} compact layout="list" />
            ))}
          </View>
        )}
      </View>

      <View
        style={[
          overviewStyles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[overviewStyles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.overviewtsx.roundProgress)}
        </Text>
        <View style={overviewStyles.roundProgress}>
          <View style={overviewStyles.roundChart}>
            <Svg width={ringSize} height={ringSize}>
              <Circle
                cx={ringCenter}
                cy={ringCenter}
                r={ringRadius}
                fill="none"
                stroke={colors.surfaceVariant}
                strokeWidth={ringStrokeWidth}
              />
              {roundArcs.map((arc) =>
                arc.length > 0 ? (
                  <Circle
                    key={arc.key}
                    cx={ringCenter}
                    cy={ringCenter}
                    r={ringRadius}
                    fill="none"
                    stroke={arc.color}
                    strokeDasharray={`${arc.length} ${ringCircumference}`}
                    strokeDashoffset={-arc.offset}
                    strokeWidth={ringStrokeWidth}
                  />
                ) : null,
              )}
            </Svg>
            <View style={overviewStyles.roundChartCenter}>
              <Text
                disableTranslation
                style={[overviewStyles.roundTotal, { color: colors.onSurface }]}
              >
                {overview.roundProgress.total.toLocaleString()}
              </Text>
              <Text
                disableTranslation
                style={[
                  overviewStyles.roundUnit,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {translateKey(en.equb.rounds)}
              </Text>
            </View>
          </View>
          <View style={overviewStyles.roundLegend}>
            {roundSegments.map((segment) => (
              <View key={segment.key} style={overviewStyles.roundLegendRow}>
                <View style={overviewStyles.roundLegendLabel}>
                  <View
                    style={[
                      overviewStyles.roundLegendDot,
                      { backgroundColor: segment.color },
                    ]}
                  />
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[
                      overviewStyles.roundLegendText,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {segment.label}
                  </Text>
                </View>
                <Text
                  disableTranslation
                  style={[
                    overviewStyles.roundLegendValue,
                    { color: colors.onSurface },
                  ]}
                >
                  {i18n.t(translateKey(en.equb.valueValue3), {
                    value0: segment.count.toLocaleString(),
                    value1:
                      overview.roundProgress.total > 0
                        ? ` · ${Math.round((segment.count / overview.roundProgress.total) * 100)}%`
                        : "",
                  })}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View
        style={[
          overviewStyles.card,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[overviewStyles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.overviewtsx.nextSteps)}
        </Text>
        {flowSteps.length ? (
          flowSteps.map((step, index) => (
            <TouchableOpacity
              key={step.key}
              accessibilityRole="button"
              accessibilityLabel={`${step.label}, ${index === 0 ? translateKey(en.common.next, "common.next") : "Upcoming"}`}
              onPress={() => navigateToStep(step)}
              style={[
                overviewStyles.stepRow,
                {
                  borderBottomColor: colors.outlineVariant,
                  borderBottomWidth:
                    index === flowSteps.length - 1
                      ? 0
                      : StyleSheet.hairlineWidth,
                },
              ]}
            >
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  overviewStyles.stepLabel,
                  { color: index === 0 ? colors.primary : colors.onSurface },
                ]}
              >
                {step.label}
              </Text>
              <View
                style={[
                  overviewStyles.stepBadge,
                  {
                    backgroundColor:
                      index === 0
                        ? colors.primaryContainer
                        : colors.surfaceVariant,
                  },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    overviewStyles.stepBadgeText,
                    {
                      color:
                        index === 0
                          ? colors.onPrimaryContainer
                          : colors.onSurfaceVariant,
                    },
                  ]}
                >
                  {index === 0
                    ? translateKey(en.onboarding.next, "onboarding.next")
                    : "Upcoming"}
                </Text>
              </View>
              <ChevronRight size={16} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          ))
        ) : (
          <Text
            disableTranslation
            style={[
              overviewStyles.stepsComplete,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {translateKey(en.equb.overviewtsx.allStepsAreComplete)}
          </Text>
        )}
        {reconciliationSummary ? (
          <InfoRow
            label={translateKey(en.equb.overviewtsx.latestReconciliation)}
            value={reconciliationSummary}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}
