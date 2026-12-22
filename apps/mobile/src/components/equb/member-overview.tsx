import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { getErrorMessage } from "@/src/utils/error-message";
import { useUserStore } from "@/src/store/auth.store";
import { useQuery } from "@tanstack/react-query";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import Svg, { Circle } from "react-native-svg";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  LoadingWorkspace,
  Metric,
  SectionTitle,
  styles,
  WorkspaceMessage,
} from "./workspace-shared";
import { scale } from "react-native-size-matters";
import { formatWeekdayDate } from "../edir/contributions/types";

type MemberSavingRound = {
  obligationId: string;
  roundNo: number | null;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  additionalOutstandingAmount?: string;
  penaltyOutstandingAmount?: string;
  status: string;
};

type MemberSavingCycle = {
  cycleId: string;
  cycleName: string;
  cycleStatus: string;
  cycleParticipationId: string;
  currency: string;
  myShare?: number;
  savingPerRound?: string;
  additionalPerRound?: string;
  totalRounds?: number;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  additionalPaidAmount?: string;
  penaltyOutstandingAmount?: string;
  penaltyPaidAmount?: string;
  additionalChargedAmount?: string;
  additionalOutstandingAmount?: string;
  advancePaidAmount?: string;
  advanceSavingPaidAmount?: string;
  advanceAdditionalPaidAmount?: string;
  advancePaidRounds?: number[];
  rounds: MemberSavingRound[];
};

function memberMoney(value: string, currency: string) {
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export function EqubMemberOverview({
  tenantId,
  selectedCycleId,
  onOpenCollections,
}: {
  tenantId: string;
  selectedCycleId?: string;
  onOpenCollections: (cycle: {
    cycleId: string;
    cycleName: string;
  }) => void;
}) {
  const { colors } = useTheme();
  const userId = useUserStore((state) => state.userData.id);
  const memberName = useUserStore((state) => state.userData.name?.trim());
  const query = useQuery({
    queryKey: ["equb-member-savings", userId, tenantId],
    queryFn: () =>
      apiRequest<{ cycles: MemberSavingCycle[] }>(
        `/api/member-portal/${encodeURIComponent(tenantId)}/EQUB/savings`,
      ),
    enabled: Boolean(tenantId && userId),
    retry: false,
  });

  if (query.isLoading) return <LoadingWorkspace />;
  if (query.error || !query.data) {
    return (
      <WorkspaceMessage
        title={translateKey(en.equb.memberOverview.overviewUnavailable)}
        description={getErrorMessage(
          query.error,
          translateKey(en.equb.memberOverview.couldNotLoadOverview),
        )}
        action={
          <Button
            title={translateKey(en.common.tryAgain)}
            onPress={() => void query.refetch()}
            loading={query.isFetching}
            mode={buttonMode.OUTLINE}
            tranparent
            textColor={colors.primary}
          />
        }
      />
    );
  }

  const cycles = query.data.cycles;
  const selectedCycle = selectedCycleId
    ? cycles.find((cycle) => cycle.cycleId === selectedCycleId)
    : (cycles.find((cycle) =>
        ["ACTIVE", "READY"].includes(cycle.cycleStatus),
      ) ?? cycles[0]);
  if (!selectedCycle) {
    return (
      <WorkspaceMessage
        title={translateKey(
          selectedCycleId
            ? en.equb.memberOverview.cycleOverviewUnavailable
            : en.equb.memberOverview.noEqubCycles,
        )}
        description={translateKey(
          selectedCycleId
            ? en.equb.memberOverview.notPartOfSelectedCycle
            : en.equb.memberOverview.notPartOfAnyCycle,
        )}
      />
    );
  }

  const positions = [
    ...new Map(
      cycles
        .filter((cycle) => cycle.cycleId === selectedCycle.cycleId)
        .map((cycle) => [cycle.cycleParticipationId, cycle]),
    ).values(),
  ];
  const weightedSum = (
    select: (position: MemberSavingCycle) => string | undefined,
  ) =>
    positions.reduce(
      (total, position) =>
        total + Number(select(position) ?? 0) * (position.myShare ?? 1),
      0,
    );
  const totalPaid =
    weightedSum((position) => position.paidAmount) +
    weightedSum((position) => position.additionalPaidAmount) +
    weightedSum((position) => position.penaltyPaidAmount) +
    weightedSum((position) => position.advancePaidAmount);
  const roundsTotal = Math.max(
    0,
    ...positions.map((position) => position.totalRounds ?? 0),
  );
  const baseRoundAmount =
    weightedSum((position) => position.savingPerRound) * roundsTotal;
  const expectedFutureAdditional = positions.reduce((total, position) => {
    const openedRounds = new Set(
      position.rounds
        .map((round) => round.roundNo)
        .filter((roundNo): roundNo is number => roundNo !== null),
    ).size;
    const unopenedRounds = Math.max(0, roundsTotal - openedRounds);
    return (
      total +
      Number(position.additionalPerRound ?? 0) *
        unopenedRounds *
        (position.myShare ?? 1)
    );
  }, 0);
  const remainingBase =
    baseRoundAmount -
    weightedSum((position) => position.paidAmount) -
    weightedSum(
      (position) =>
        position.advanceSavingPaidAmount ?? position.advancePaidAmount,
    );
  const remainingFutureAdditional =
    expectedFutureAdditional -
    weightedSum((position) => position.advanceAdditionalPaidAmount);
  const totalRemaining =
    Math.max(0, remainingBase) +
    Math.max(0, remainingFutureAdditional) +
    weightedSum((position) => position.additionalOutstandingAmount) +
    weightedSum((position) => position.penaltyOutstandingAmount);
  const roundsPaid = Array.from({ length: roundsTotal }, (_, index) => index + 1)
    .filter((roundNo) =>
      positions.every((position) => {
        const openedRound = position.rounds.find(
          (round) => round.roundNo === roundNo,
        );
        return (
          openedRound?.status === "PAID" ||
          position.advancePaidRounds?.includes(roundNo) === true
        );
      }),
    ).length;
  const roundsRemaining = Math.max(0, roundsTotal - roundsPaid);
  const paidPercent = roundsTotal ? (roundsPaid / roundsTotal) * 100 : 0;
  const dueRounds = new Map<number, { outstanding: number; status: string }>();
  for (const position of positions) {
    for (const round of position.rounds) {
      if (round.roundNo === null) continue;
      const current = dueRounds.get(round.roundNo) ?? {
        outstanding: 0,
        status: "UNPAID",
      };
      current.outstanding +=
        (Number(round.outstandingAmount) +
          Number(round.additionalOutstandingAmount ?? 0) +
          Number(round.penaltyOutstandingAmount ?? 0)) *
        (position.myShare ?? 1);
      if (
        round.status === "IN_REVIEW" ||
        (current.status !== "IN_REVIEW" && round.status === "PARTIALLY_PAID")
      ) {
        current.status = round.status;
      }
      dueRounds.set(round.roundNo, current);
    }
  }
  const unpaidRounds = [...dueRounds.entries()]
    .filter(([, round]) => round.outstanding > 0)
    .sort(([first], [second]) => first - second);
  const ringSize = 88;
  const ringCenter = ringSize / 2;
  const ringRadius = 32;
  const ringStroke = 9;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const currency = selectedCycle.currency;
  const metrics = [
    {
      label: translateKey(en.equb.memberOverview.totalPaid),
      value: memberMoney(String(totalPaid), currency),
      hint: translateKey(en.equb.memberOverview.confirmedPayments),
    },
    {
      label: translateKey(en.equb.memberOverview.totalRemaining),
      value: memberMoney(String(totalRemaining), currency),
      hint: translateKey(en.equb.memberOverview.remainingAcrossAllRounds),
    },
  ];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, componentStyles.content]}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          tintColor={colors.primary}
          colors={[colors.primary]}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        title={
          memberName
            ? i18n.t(translateKey(en.equb.memberOverview.welcomeMember), {
                name: memberName,
              })
            : translateKey(en.equb.memberOverview.welcome)
        }
        description={formatWeekdayDate(new Date().toISOString())}
      />
      {Array.from({ length: Math.ceil(metrics.length / 2) }, (_, index) => {
        const row = metrics.slice(index * 2, index * 2 + 2);
        return (
          <View key={`metric-row-${index}`} style={componentStyles.metricRow}>
            {row.map((metric) => (
              <View key={metric.label} style={componentStyles.metricCell}>
                <Metric {...metric} compact />
              </View>
            ))}
            {row.length === 1 ? (
              <View style={componentStyles.metricCell} />
            ) : null}
          </View>
        );
      })}
      <View
        style={[
          styles.card,
          componentStyles.roundCard,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.memberOverview.yourRounds)}
        </Text>
        <View style={componentStyles.roundProgress}>
          <View style={componentStyles.roundChart}>
            <Svg width={ringSize} height={ringSize}>
              <Circle
                cx={ringCenter}
                cy={ringCenter}
                r={ringRadius}
                fill="none"
                stroke={colors.surfaceVariant}
                strokeWidth={ringStroke}
              />
              {roundsTotal > 0 && roundsPaid > 0 ? (
                <Circle
                  cx={ringCenter}
                  cy={ringCenter}
                  r={ringRadius}
                  fill="none"
                  stroke={colors.primary}
                  strokeDasharray={`${(paidPercent / 100) * ringCircumference} ${ringCircumference}`}
                  strokeWidth={ringStroke}
                  strokeLinecap="round"
                  rotation={-90}
                  origin={`${ringCenter}, ${ringCenter}`}
                />
              ) : null}
            </Svg>
            <View style={componentStyles.roundChartCenter}>
              <Text
                disableTranslation
                style={[
                  componentStyles.roundTotal,
                  { color: colors.onSurface },
                ]}
              >
                {roundsTotal}
              </Text>
              <Text
                disableTranslation
                style={[
                  componentStyles.roundUnit,
                  { color: colors.onSurfaceVariant },
                ]}
              >
                {translateKey(en.equb.rounds)}
              </Text>
            </View>
          </View>
          <View style={componentStyles.roundLegend}>
            <View style={componentStyles.legendRow}>
              <Text
                disableTranslation
                style={[styles.body, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.equb.memberOverview.paid)}
              </Text>
              <Text
                disableTranslation
                style={[styles.cardTitle, { color: colors.onSurface }]}
              >
                {roundsPaid}
              </Text>
            </View>
            <View style={componentStyles.legendRow}>
              <Text
                disableTranslation
                style={[styles.body, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.equb.memberOverview.remaining)}
              </Text>
              <Text
                disableTranslation
                style={[styles.cardTitle, { color: colors.onSurface }]}
              >
                {roundsRemaining}
              </Text>
            </View>
          </View>
        </View>
      </View>
      <View
        style={[
          styles.card,
          componentStyles.dueCard,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.memberOverview.duePayments)}
        </Text>
        {unpaidRounds.length ? (
          <>
            {unpaidRounds.map(([roundNo, round], index) => {
              const statusKey =
                round.status === "IN_REVIEW"
                  ? en.equb.memberOverview.inReview
                  : round.status === "PARTIALLY_PAID"
                    ? en.equb.memberOverview.partiallyPaid
                    : en.equb.memberOverview.unpaid;
              const statusColors =
                round.status === "IN_REVIEW"
                  ? {
                      backgroundColor: colors.tertiaryContainer,
                      color: colors.onTertiaryContainer,
                    }
                  : round.status === "PARTIALLY_PAID"
                    ? {
                        backgroundColor: colors.secondaryContainer,
                        color: colors.onSecondaryContainer,
                      }
                    : {
                        backgroundColor: colors.errorContainer,
                        color: colors.onErrorContainer,
                      };
              return (
                <View
                  key={roundNo}
                  style={[
                    componentStyles.dueRoundRow,
                    {
                      borderBottomColor: colors.outlineVariant,
                      borderBottomWidth:
                        index === unpaidRounds.length - 1
                          ? 0
                          : StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.dueRoundLabel,
                      { color: colors.onSurface },
                    ]}
                  >
                    {i18n.t(
                      translateKey(en.equb.memberOverview.roundNumber),
                      { number: roundNo },
                    )}
                  </Text>
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.dueRoundAmount,
                      { color: colors.onSurface },
                    ]}
                  >
                    {memberMoney(String(round.outstanding), currency)}
                  </Text>
                  <View
                    style={[
                      componentStyles.statusBadge,
                      { backgroundColor: statusColors.backgroundColor },
                    ]}
                  >
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.statusText,
                        { color: statusColors.color },
                      ]}
                    >
                      {translateKey(statusKey)}
                    </Text>
                  </View>
                </View>
              );
            })}
            <Button
              title={translateKey(en.equb.memberOverview.openCollections)}
              onPress={() =>
                onOpenCollections({
                  cycleId: selectedCycle.cycleId,
                  cycleName: selectedCycle.cycleName,
                })
              }
              style={componentStyles.collectionButton}
              contentStyle={componentStyles.collectionButtonContent}
            />
          </>
        ) : (
          <Text
            disableTranslation
            style={[
              componentStyles.noDuePayments,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {translateKey(
              en.equb.memberOverview.noOpenedRoundsUnpaidBalance,
            )}
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

const componentStyles = StyleSheet.create({
  content: {
    padding: 14,
    paddingBottom: 24,
    gap: 10,
  },
  metricRow: {
    flexDirection: "row",
    gap: 8,
  },
  metricCell: {
    flex: 1,
  },
  roundCard: {
    padding: 12,
    borderRadius: 12,
    gap: 8,
  },
  roundProgress: {
    minHeight: 100,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  roundChart: {
    width: 88,
    height: 88,
    alignItems: "center",
    justifyContent: "center",
  },
  roundChartCenter: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
  },
  roundTotal: {
    fontSize: scale(20),
    fontFamily: "PlusJakartaSansBold",
  },
  roundUnit: {
    fontSize: scale(10),
  },
  roundLegend: {
    flex: 1,
    gap: 8,
  },
  dueCard: {
    gap: 6,
  },
  dueRoundRow: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
  },
  dueRoundLabel: {
    flex: 1,
    minWidth: 0,
    fontSize: scale(11),
  },
  dueRoundAmount: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  statusText: {
    fontSize: scale(9),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  noDuePayments: {
    fontSize: scale(11),
  },
  collectionButton: {
    marginBottom: 0,
  },
  collectionButtonContent: {
    height: 44,
  },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
});
