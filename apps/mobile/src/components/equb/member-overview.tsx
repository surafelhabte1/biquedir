import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { getErrorMessage } from "@/src/utils/error-message";
import { useUserStore } from "@/src/store/auth.store";
import { useQuery } from "@tanstack/react-query";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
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

type MemberSavingRound = {
  obligationId: string;
  roundNo: number | null;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  status: string;
};

type MemberSavingCycle = {
  cycleId: string;
  cycleName: string;
  cycleStatus: string;
  cycleParticipationId: string;
  currency: string;
  expectedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  penaltyOutstandingAmount?: string;
  additionalChargedAmount?: string;
  additionalOutstandingAmount?: string;
  rounds: MemberSavingRound[];
};

function sum(
  positions: MemberSavingCycle[],
  select: (position: MemberSavingCycle) => string | undefined,
) {
  return positions.reduce(
    (total, position) => total + Number(select(position) ?? 0),
    0,
  );
}

function memberMoney(value: string, currency: string) {
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency,
  }).format(Number(value));
}

export function EqubMemberOverview({
  tenantId,
  selectedCycleId,
}: {
  tenantId: string;
  selectedCycleId?: string;
}) {
  const { colors } = useTheme();
  const userId = useUserStore((state) => state.userData.id);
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
  const expected = sum(positions, (position) => position.expectedAmount);
  const paid = sum(positions, (position) => position.paidAmount);
  const outstanding = sum(positions, (position) => position.outstandingAmount);
  const penaltyOwed = sum(
    positions,
    (position) => position.penaltyOutstandingAmount,
  );
  const additionalCharged = sum(
    positions,
    (position) => position.additionalChargedAmount,
  );
  const additionalOwed = sum(
    positions,
    (position) => position.additionalOutstandingAmount,
  );
  const roundsByNumber = new Map<string, MemberSavingRound[]>();
  for (const position of positions) {
    for (const round of position.rounds) {
      const key =
        round.roundNo === null ? round.obligationId : String(round.roundNo);
      roundsByNumber.set(key, [...(roundsByNumber.get(key) ?? []), round]);
    }
  }
  const roundsTotal = roundsByNumber.size;
  const roundsPaid = [...roundsByNumber.values()].filter((rounds) =>
    rounds.every((round) => round.status === "PAID"),
  ).length;
  const roundsRemaining = Math.max(0, roundsTotal - roundsPaid);
  const paidPercent = roundsTotal ? (roundsPaid / roundsTotal) * 100 : 0;
  const ringSize = 112;
  const ringCenter = ringSize / 2;
  const ringRadius = 42;
  const ringStroke = 12;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const currency = selectedCycle.currency;
  const metrics = [
    {
      label: translateKey(en.equb.memberOverview.savedSoFar),
      value: memberMoney(String(paid), currency),
      hint: i18n.t(translateKey(en.equb.memberOverview.ofExpected), {
        amount: memberMoney(String(expected), currency),
      }),
    },
    {
      label: translateKey(en.equb.memberOverview.stillToPay),
      value: memberMoney(String(outstanding), currency),
      hint: translateKey(en.equb.memberOverview.acrossYourRounds),
    },
    {
      label: translateKey(en.equb.memberOverview.penaltyOwed),
      value: memberMoney(String(penaltyOwed), currency),
      hint: translateKey(en.equb.memberOverview.outstandingPenalties),
    },
    ...(additionalCharged > 0
      ? [
          {
            label: translateKey(en.equb.memberOverview.additionalSaving),
            value: memberMoney(String(additionalOwed), currency),
            hint: i18n.t(translateKey(en.equb.memberOverview.ofCharged), {
              amount: memberMoney(String(additionalCharged), currency),
            }),
          },
        ]
      : []),
    {
      label: translateKey(en.equb.memberOverview.roundsPaid),
      value: i18n.t(translateKey(en.equb.memberOverview.paidOfTotal), {
        paid: roundsPaid,
        total: roundsTotal,
      }),
      hint: i18n.t(translateKey(en.equb.memberOverview.roundsRemaining), {
        count: roundsRemaining,
      }),
    },
  ];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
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
        eyebrow={translateKey(en.equb.memberOverview.myEqub)}
        title={translateKey(en.equb.memberOverview.myOverview)}
        description={selectedCycle.cycleName}
      />
      {Array.from({ length: Math.ceil(metrics.length / 2) }, (_, index) => {
        const row = metrics.slice(index * 2, index * 2 + 2);
        return (
          <View key={`metric-row-${index}`} style={componentStyles.metricRow}>
            {row.map((metric) => (
              <View key={metric.label} style={componentStyles.metricCell}>
                <Metric {...metric} />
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
    </ScrollView>
  );
}

const componentStyles = StyleSheet.create({
  metricRow: {
    flexDirection: "row",
    gap: 10,
  },
  metricCell: {
    flex: 1,
  },
  roundProgress: {
    minHeight: 140,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
  },
  roundChart: {
    width: 112,
    height: 112,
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
    gap: 12,
  },
  legendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
});
