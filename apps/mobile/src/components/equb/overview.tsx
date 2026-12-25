import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { OverviewViewToggle } from "@/src/components/common/overview-view-toggle";
import { useOverviewViewStore } from "@/src/store/overview-view.store";
import {
  getEqubOverviewSteps,
  type EqubOverviewStepKey,
} from "../../../../../packages/contracts/src/equb";
import { router, type Href } from "expo-router";
import {
  CheckCircle2,
  Circle,
  CircleDot,
  ClipboardCheck,
  HandCoins,
  UsersRound,
  Wallet,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import {
  formatMoney,
  formatStatus,
  styles,
  WorkspaceMessage,
} from "./workspace-shared";
import {
  Card,
  HeroBand,
  HeroOverlap,
  IconTile,
  kit,
  ListRow,
  Pill,
  ProgressBar,
  SectionHeader,
  StatTile,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import type { EqubWorkspaceDataResult } from "./workspace-data";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { scale } from "react-native-size-matters";

/** Round progress "awaiting signature" colour from the approved design. */
const AWAITING_ROUND_COLOR = "#FDE047";

type EqubOverviewTab = "collection" | "draw" | "payout";
type MetricItem = {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: Tone;
  hintTone?: Tone;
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

const overviewStyles = StyleSheet.create({
  scroll: {
    paddingBottom: 28,
  },
  body: {
    paddingHorizontal: 14,
    gap: 10,
  },
  compactCard: {
    padding: 12,
    gap: 10,
  },
  heroTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  heroMain: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 8,
    marginBottom: 14,
  },
  heroText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  grid: {
    gap: 8,
  },
  gridRow: {
    flexDirection: "row",
    gap: 8,
  },
  blocks: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  block: {
    height: 18,
    borderRadius: 6,
  },
  stackedBar: {
    height: 14,
    borderRadius: 7,
    flexDirection: "row",
    overflow: "hidden",
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 6,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  legendText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansMedium",
  },
  stepsBody: {
    marginTop: 0,
  },
  stepsComplete: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansMedium",
    paddingBottom: 14,
  },
  reconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  reconText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  reconTitle: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  reconBody: {
    fontSize: scale(10.5),
  },
  emptyCard: {
    margin: 14,
  },
  emptyTitle: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  emptyBody: {
    fontSize: scale(11),
    lineHeight: scale(17),
  },
});

/** Above this many rounds the progress card switches from blocks to one stacked bar. */
const maxRoundBlocks = 24;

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
      <Card style={overviewStyles.emptyCard}>
        <Text
          disableTranslation
          style={[overviewStyles.emptyTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.overviewtsx.noCurrentCycle)}
        </Text>
        <Text
          disableTranslation
          style={[overviewStyles.emptyBody, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(
            en.equb.overviewtsx
              .thereIsNoActiveOrReadyCycleAvailableForThisWorkspace,
          )}
        </Text>
      </Card>
    );
  }

  const { participants, contributions, payouts } = overview;
  const expected = Number(contributions.expectedAmount);
  const collected = Number(contributions.collectedAmount);
  const collectionRate =
    Number.isFinite(expected) && Number.isFinite(collected) && expected > 0
      ? Math.min(100, Math.max(0, (collected / expected) * 100))
      : 0;
  const metrics: MetricItem[] = [
    {
      label: translateKey(en.edir.contributions.collected2),
      value: formatMoney(contributions.collectedAmount, undefined),
      icon: Wallet,
      tone: "success",
    },
    {
      label: translateKey(en.common.members, "common.members"),
      value: participants.people.toLocaleString(),
      icon: UsersRound,
      tone: "neutral",
    },
    {
      label: translateKey(en.equb.overviewtsx.paidOut),
      value: formatMoney(payouts.fulfilledAmount, undefined),
      icon: HandCoins,
      tone: "primary",
    },
  ];
  // Collected, members and paid out share one compact row of tiles.
  const summaryMetrics = metrics;
  const roundSegments: RoundSegment[] = [
    {
      key: "finished",
      label: translateKey(en.equb.finished, "equb.finished"),
      count: overview.roundProgress.finished,
      color: colors.primary,
    },
    {
      key: "awaitingSignature",
      label: translateKey(en.equb.awaiting),
      count: overview.roundProgress.awaitingSignature,
      color: AWAITING_ROUND_COLOR,
    },
    {
      key: "remaining",
      label: translateKey(en.common.remaining, "common.remaining"),
      count: overview.roundProgress.remaining,
      color: colors.outlineVariant,
    },
  ];
  const roundTotal = overview.roundProgress.total;
  const roundBlocks =
    roundTotal > 0 && roundTotal <= maxRoundBlocks
      ? roundSegments.flatMap((segment) =>
          Array.from({ length: segment.count }, () => segment.color),
        )
      : [];
  const allSteps = getEqubOverviewSteps(overview);
  const doneCount = allSteps.filter((step) => step.done).length;
  const nextStepKey = allSteps.find((step) => !step.done)?.key;
  const flowSteps: (OverviewStep & { done: boolean })[] = allSteps.map(
    ({ key, done }) => ({ key, done, ...stepDestinations[key] }),
  );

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

  const lifecycleStatus = cycle.lifecycleStatus ?? "";
  const lifecycleTone =
    lifecycleStatus.toUpperCase() === "ACTIVE" ? "success" : "neutral";
  const frequency = cycle.snapshot?.rules?.frequencyCode;
  const onHeroMuted = { color: colors.onPrimary, opacity: 0.82 };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={overviewStyles.scroll}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.onPrimary}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
        />
      }
    >
      <HeroBand>
        <View style={overviewStyles.heroTop}>
          <Text disableTranslation style={[kit.heroLabel, onHeroMuted]}>
            {frequency ? formatStatus(frequency) : cycle.name}
          </Text>
          {lifecycleStatus ? (
            <Pill label={formatStatus(lifecycleStatus)} tone={lifecycleTone} />
          ) : null}
        </View>
        <View style={overviewStyles.heroMain}>
          <View style={overviewStyles.heroText}>
            <Text
              disableTranslation
              numberOfLines={2}
              style={[kit.heroTitle, { color: colors.onPrimary }]}
            >
              {cycle.name}
            </Text>
            <Text disableTranslation style={[kit.heroBody, onHeroMuted]}>
              {i18n.t(translateKey(en.equb.overviewtsx.roundsFinishedOfTotal), {
                value0: overview.roundProgress.finished.toLocaleString(),
                value1: roundTotal.toLocaleString(),
              })}
            </Text>
          </View>
          <OverviewViewToggle onHero />
        </View>
        <ProgressBar percent={collectionRate} onHero />
      </HeroBand>

      <HeroOverlap style={overviewStyles.body}>
        {overviewView === "grid" ? (
          <View style={overviewStyles.gridRow}>
            {summaryMetrics.map((metric) => (
              <StatTile key={metric.label} {...metric} />
            ))}
          </View>
        ) : (
          <View style={overviewStyles.grid}>
            {summaryMetrics.map((metric) => (
              <StatTile key={metric.label} {...metric} layout="list" />
            ))}
          </View>
        )}

        <Card style={overviewStyles.compactCard}>
          <SectionHeader
            title={translateKey(en.equb.overviewtsx.roundProgress)}
          />
          {roundBlocks.length ? (
            <View style={overviewStyles.blocks}>
              {roundBlocks.map((color, index) => (
                <View
                  key={`round-${index}`}
                  style={[
                    overviewStyles.block,
                    {
                      backgroundColor: color,
                      width: `${100 / Math.min(roundBlocks.length, 12) - 1}%`,
                      flexGrow: 1,
                    },
                  ]}
                />
              ))}
            </View>
          ) : (
            <View
              style={[
                overviewStyles.stackedBar,
                { backgroundColor: colors.outlineVariant },
              ]}
            >
              {roundSegments.map((segment) =>
                segment.count > 0 ? (
                  <View
                    key={segment.key}
                    style={{
                      flex: segment.count,
                      backgroundColor: segment.color,
                    }}
                  />
                ) : null,
              )}
            </View>
          )}
          <View style={overviewStyles.legend}>
            {roundSegments.map((segment) => (
              <View key={segment.key} style={overviewStyles.legendItem}>
                <View
                  style={[
                    overviewStyles.legendDot,
                    { backgroundColor: segment.color },
                  ]}
                />
                <Text
                  disableTranslation
                  style={[
                    overviewStyles.legendText,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {segment.label}{" "}
                  {i18n.t(translateKey(en.equb.valueValue3), {
                    value0: segment.count.toLocaleString(),
                    value1:
                      roundTotal > 0
                        ? ` · ${Math.round((segment.count / roundTotal) * 100)}%`
                        : "",
                  })}
                </Text>
              </View>
            ))}
          </View>
        </Card>

        <Card flush>
          <SectionHeader
            title={translateKey(en.equb.overviewtsx.nextSteps)}
            meta={i18n.t(translateKey(en.equb.overviewtsx.stepsDone), {
              value0: doneCount,
              value1: allSteps.length,
            })}
          />
          <View style={overviewStyles.stepsBody}>
            {nextStepKey ? null : (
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
            {flowSteps.map((step, index) => {
              const isNext = step.key === nextStepKey;
              const StepIcon = step.done
                ? CheckCircle2
                : isNext
                  ? CircleDot
                  : Circle;
              const iconColor = step.done
                ? toneColors(theme, "success").fg
                : isNext
                  ? colors.primary
                  : colors.outline;
              const stateLabel = step.done
                ? translateKey(en.common.done, "common.done")
                : isNext
                  ? translateKey(en.common.next, "common.next")
                  : translateKey(en.equb.overviewtsx.upcoming);
              return (
                <ListRow
                  key={step.key}
                  title={step.label}
                  accessibilityLabel={`${i18n.t(step.label)}, ${i18n.t(stateLabel)}`}
                  onPress={() => navigateToStep(step)}
                  highlighted={isNext}
                  dense
                  last={index === flowSteps.length - 1}
                  leading={<StepIcon size={20} color={iconColor} />}
                  trailing={
                    isNext ? (
                      <Pill label={stateLabel} tone="primary" />
                    ) : undefined
                  }
                />
              );
            })}
          </View>
        </Card>

        {reconciliationSummary ? (
          <Card style={overviewStyles.compactCard}>
            <View style={overviewStyles.reconRow}>
              <IconTile icon={ClipboardCheck} tone="neutral" size={32} />
              <View style={overviewStyles.reconText}>
                <Text
                  disableTranslation
                  style={[
                    overviewStyles.reconTitle,
                    { color: colors.onSurface },
                  ]}
                >
                  {translateKey(en.equb.overviewtsx.latestReconciliation)}
                </Text>
                <Text
                  disableTranslation
                  style={[
                    overviewStyles.reconBody,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {reconciliationSummary}
                </Text>
              </View>
            </View>
          </Card>
        ) : null}
      </HeroOverlap>
    </ScrollView>
  );
}
