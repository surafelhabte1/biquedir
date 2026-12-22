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
  InfoRow,
  LoadingWorkspace,
  Metric,
  SectionTitle,
  styles,
  WorkspaceMessage,
} from "./workspace-shared";
import { scale } from "react-native-size-matters";
import { formatWeekdayDate } from "../edir/contributions/types";
import { useBottomSheetStore } from "@/src/store/bottom-sheet.store";

type MemberSavingRound = {
  obligationId: string;
  roundNo: number | null;
  dueDate?: string | null;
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
  participationNo: number;
  turnNo: number | null;
  payoutStatus: "PENDING" | "PAID";
  roundDetails?: MemberPayoutDetails;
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

type MemberPayoutDetails = {
  roundNo: number;
  positionNo: number;
  acquisitionMethod: "PURCHASED" | "NORMAL_SELECTION";
  purchaseAmount: string | null;
  scheduledDate: string | null;
  roundStatus: string;
  expectedPayoutAmount: string;
  deductionsAmount: string;
  netPayoutAmount: string;
  payoutStatus: "PENDING" | "PARTIALLY_PAID" | "PAID";
  paymentDate: string | null;
  paymentMethod: string | null;
  transactionReference: string | null;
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
  onOpenCollections: (cycle: { cycleId: string; cycleName: string }) => void;
}) {
  const { colors } = useTheme();
  const openBottomSheet = useBottomSheetStore((state) => state.openBottomSheet);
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
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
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
  const roundsPaid = Array.from(
    { length: roundsTotal },
    (_, index) => index + 1,
  ).filter((roundNo) =>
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
          componentStyles.payoutSummaryCard,
          { backgroundColor: colors.surface, borderColor: colors.outline },
        ]}
      >
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.memberOverview.payoutSummary)}
        </Text>
        {positions.map((position, index) => {
          const paid = position.payoutStatus === "PAID";
          const roundDetails = position.roundDetails;
          return (
            <View
              key={position.cycleParticipationId}
              style={[
                componentStyles.payoutSummaryPosition,
                index > 0 && {
                  borderTopColor: colors.outlineVariant,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  paddingTop: 8,
                },
              ]}
            >
              <View style={componentStyles.payoutSummaryRow}>
                <View style={componentStyles.payoutSummaryFields}>
                  <View style={componentStyles.payoutSummaryField}>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.payoutSummaryLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {translateKey(en.equb.memberOverview.winningRound)}
                    </Text>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.payoutSummaryValue,
                        { color: colors.onSurface },
                      ]}
                    >
                      {position.turnNo
                        ? i18n.t(
                            translateKey(en.equb.memberOverview.roundNumber),
                            { number: position.turnNo },
                          )
                        : translateKey(en.equb.memberOverview.notAssigned)}
                    </Text>
                  </View>
                  <View style={componentStyles.payoutSummaryField}>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.payoutSummaryLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {translateKey(en.equb.memberOverview.position)}
                    </Text>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.payoutSummaryValue,
                        { color: colors.onSurface },
                      ]}
                    >
                      #{position.participationNo}
                    </Text>
                  </View>
                </View>
                <View style={componentStyles.payoutStatusField}>
                  <Text
                    disableTranslation
                    style={[
                      componentStyles.payoutSummaryLabel,
                      { color: colors.onSurfaceVariant },
                    ]}
                  >
                    {translateKey(en.equb.memberOverview.payoutStatus)}
                  </Text>
                  <View
                    style={[
                      componentStyles.payoutStatusBadge,
                      {
                        backgroundColor: paid
                          ? colors.tertiaryContainer
                          : colors.secondaryContainer,
                      },
                    ]}
                  >
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.payoutStatusText,
                        {
                          color: paid
                            ? colors.onTertiaryContainer
                            : colors.onSecondaryContainer,
                        },
                      ]}
                    >
                      {translateKey(
                        paid
                          ? en.equb.memberOverview.payoutPaid
                          : en.equb.memberOverview.payoutPending,
                      )}
                    </Text>
                  </View>
                </View>
              </View>
              {roundDetails ? (
                <Button
                  title={translateKey(en.equb.memberOverview.viewDetails)}
                  onPress={() =>
                    openBottomSheet({
                      snapPoints: "auto",
                      fitToContents: true,
                      children: (
                        <PayoutDetailsSheet
                          details={roundDetails}
                          currency={position.currency}
                        />
                      ),
                      containerStyle: {
                        header: { paddingHorizontal: 10 },
                        body: { paddingHorizontal: 20 },
                      },
                    })
                  }
                  mode={buttonMode.OUTLINE}
                  tranparent
                  textColor={colors.primary}
                  style={componentStyles.viewDetailsButton}
                  contentStyle={componentStyles.viewDetailsButtonContent}
                />
              ) : null}
            </View>
          );
        })}
      </View>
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
                    {i18n.t(translateKey(en.equb.memberOverview.roundNumber), {
                      number: roundNo,
                    })}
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
            {translateKey(en.equb.memberOverview.noOpenedRoundsUnpaidBalance)}
          </Text>
        )}
      </View>
    </ScrollView>
  );
}

function formatPayoutDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(
        date,
      );
}

function detailStatusLabel(status: string) {
  const statusKeys: Record<string, string> = {
    SELECTED: en.equb.memberOverview.roundSelected,
    AUTHORIZED: en.equb.memberOverview.roundAuthorized,
    FULFILLED: en.equb.memberOverview.payoutPaid,
    PARTIALLY_PAID: en.equb.memberOverview.payoutPartiallyPaid,
    ORDER_ASSIGNED: en.equb.memberOverview.orderAssigned,
  };
  const key = statusKeys[status];
  return key ? translateKey(key) : status.replaceAll("_", " ");
}

function payoutStatusLabel(status: MemberPayoutDetails["payoutStatus"]) {
  if (status === "PAID") return translateKey(en.equb.memberOverview.payoutPaid);
  if (status === "PARTIALLY_PAID") {
    return translateKey(en.equb.memberOverview.payoutPartiallyPaid);
  }
  return translateKey(en.equb.memberOverview.payoutPending);
}

function paymentMethodLabel(method: string) {
  if (method === "CASH") return translateKey(en.common.cash);
  if (method === "MOBILE_TRANSFER") {
    return translateKey(en.equb.memberOverview.mobileTransfer);
  }
  if (method === "BRANCH_TRANSFER") {
    return translateKey(en.equb.memberOverview.branchTransfer);
  }
  return method.replaceAll("_", " ");
}

function PayoutDetailsSheet({
  details,
  currency,
}: {
  details: MemberPayoutDetails;
  currency: string;
}) {
  const { colors } = useTheme();

  return (
    <View style={componentStyles.detailSheet}>
      <View style={componentStyles.detailSection}>
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.memberOverview.roundDetails)}
        </Text>
        <InfoRow
          label={translateKey(en.equb.memberOverview.winningRound)}
          value={i18n.t(translateKey(en.equb.memberOverview.roundNumber), {
            number: details.roundNo,
          })}
          compact
        />
        <InfoRow
          label={translateKey(en.equb.memberOverview.position)}
          value={`#${details.positionNo}`}
          compact
        />
        <InfoRow
          label={translateKey(en.equb.memberOverview.acquisitionMethod)}
          value={translateKey(
            details.acquisitionMethod === "PURCHASED"
              ? en.equb.memberOverview.purchased
              : en.equb.memberOverview.normalSelection,
          )}
          compact
        />
        {details.purchaseAmount !== null ? (
          <InfoRow
            label={translateKey(en.equb.memberOverview.purchaseAmount)}
            value={memberMoney(details.purchaseAmount, currency)}
            compact
          />
        ) : null}
        {details.scheduledDate ? (
          <InfoRow
            label={translateKey(en.equb.memberOverview.scheduledDate)}
            value={formatPayoutDate(details.scheduledDate)}
            compact
          />
        ) : null}
        <InfoRow
          label={translateKey(en.equb.memberOverview.roundStatus)}
          value={detailStatusLabel(details.roundStatus)}
          compact
        />
      </View>
      <View style={componentStyles.detailSection}>
        <Text
          disableTranslation
          style={[styles.cardTitle, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.memberOverview.payoutDetails)}
        </Text>
        <InfoRow
          label={translateKey(en.equb.memberOverview.expectedPayout)}
          value={memberMoney(details.expectedPayoutAmount, currency)}
          compact
        />
        {Number(details.deductionsAmount) > 0 ? (
          <InfoRow
            label={translateKey(en.equb.memberOverview.deductions)}
            value={memberMoney(details.deductionsAmount, currency)}
            compact
          />
        ) : null}
        <InfoRow
          label={translateKey(en.equb.memberOverview.netPayout)}
          value={memberMoney(details.netPayoutAmount, currency)}
          compact
        />
        <InfoRow
          label={translateKey(en.equb.memberOverview.payoutStatus)}
          value={payoutStatusLabel(details.payoutStatus)}
          compact
        />
        {details.paymentDate ? (
          <InfoRow
            label={translateKey(en.equb.memberOverview.paymentDate)}
            value={formatPayoutDate(details.paymentDate)}
            compact
          />
        ) : null}
        {details.paymentMethod ? (
          <InfoRow
            label={translateKey(en.equb.memberOverview.paymentMethod)}
            value={paymentMethodLabel(details.paymentMethod)}
            compact
          />
        ) : null}
        {details.transactionReference ? (
          <InfoRow
            label={translateKey(en.equb.memberOverview.transactionReference)}
            value={details.transactionReference}
            compact
          />
        ) : null}
      </View>
    </View>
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
  payoutSummaryCard: {
    padding: 12,
    borderRadius: 12,
    gap: 8,
  },
  payoutSummaryPosition: {
    gap: 4,
  },
  payoutSummaryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  payoutSummaryFields: {
    flex: 1,
    flexDirection: "row",
    gap: 8,
  },
  payoutSummaryField: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  payoutStatusField: {
    alignItems: "flex-start",
    gap: 2,
  },
  payoutSummaryLabel: {
    fontSize: scale(9),
  },
  payoutSummaryValue: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  payoutStatusBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  payoutStatusText: {
    fontSize: scale(9),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  viewDetailsButton: {
    width: "100%",
    marginBottom: 0,
    marginTop: 10,
  },
  viewDetailsButtonContent: {
    height: 40,
  },
  detailSheet: {
    gap: 14,
    paddingBottom: 8,
  },
  detailSection: {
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
