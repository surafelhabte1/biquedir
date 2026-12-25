import i18n from "@/i18n";
import Button, { buttonMode } from "@/src/components/ui/button";
import { Text } from "@/src/components/ui/text";
import { apiRequest } from "@/src/services/api";
import { getErrorMessage } from "@/src/utils/error-message";
import { useUserStore } from "@/src/store/auth.store";
import { useQuery } from "@tanstack/react-query";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  InfoRow,
  LoadingWorkspace,
  styles,
  WorkspaceMessage,
} from "./workspace-shared";
import { scale } from "react-native-size-matters";
import { formatWeekdayDate } from "../edir/contributions/types";
import { router } from "expo-router";
import {
  CalendarDays,
  CalendarX,
  ChevronRight,
  Gift,
  Hourglass,
} from "lucide-react-native";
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
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";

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

export type MemberSavingCycle = {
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

export type MemberPayoutDetails = {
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

export function memberMoney(value: string, currency: string) {
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(Number(value));
}

function amountNumber(value: number) {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(
    value,
  );
}

function shortDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
      }).format(date);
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
  const theme = useTheme();
  const { colors } = theme;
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
  const isRoundPaid = (roundNo: number) =>
    positions.every((position) => {
      const openedRound = position.rounds.find(
        (round) => round.roundNo === roundNo,
      );
      return (
        openedRound?.status === "PAID" ||
        position.advancePaidRounds?.includes(roundNo) === true
      );
    });
  const paidPercent = roundsTotal ? (roundsPaid / roundsTotal) * 100 : 0;
  const dueRounds = new Map<
    number,
    { outstanding: number; status: string; dueDate: string | null }
  >();
  for (const position of positions) {
    for (const round of position.rounds) {
      if (round.roundNo === null) continue;
      const current = dueRounds.get(round.roundNo) ?? {
        outstanding: 0,
        status: "UNPAID",
        dueDate: round.dueDate ?? null,
      };
      if (!current.dueDate && round.dueDate) current.dueDate = round.dueDate;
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
  const currency = selectedCycle.currency;
  const metrics = [
    {
      label: translateKey(en.equb.memberOverview.totalPaid),
      value: amountNumber(totalPaid),
      hint: translateKey(en.equb.memberOverview.confirmedPayments),
    },
    {
      label: translateKey(en.equb.memberOverview.totalRemaining),
      value: amountNumber(totalRemaining),
      hint: translateKey(en.equb.memberOverview.remainingAcrossAllRounds),
    },
  ];

  const payoutRounds = new Set(
    positions
      .map((position) => position.turnNo)
      .filter((turnNo): turnNo is number => Boolean(turnNo)),
  );
  const showRoundBlocks = roundsTotal > 0 && roundsTotal <= 24;
  const heroMuted = { color: colors.onPrimary, opacity: 0.82 };
  const dueTone = (status: string): Tone =>
    status === "IN_REVIEW"
      ? "warning"
      : status === "PARTIALLY_PAID"
        ? "warning"
        : "danger";

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={componentStyles.scroll}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
          tintColor={colors.onPrimary}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      <HeroBand>
        <Text disableTranslation style={[componentStyles.welcome, heroMuted]}>
          {i18n.t(translateKey(en.equb.memberOverview.welcomeShort))}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[componentStyles.memberName, { color: colors.onPrimary }]}
        >
          {memberName ||
            i18n.t(translateKey(en.equb.memberOverview.memberFallback))}
        </Text>
        <View style={componentStyles.heroStats}>
          {metrics.map((metric, index) => (
            <View
              key={metric.label}
              style={[
                componentStyles.heroStat,
                index > 0 && componentStyles.heroStatDivided,
              ]}
            >
              <Text
                disableTranslation
                style={[componentStyles.heroStatLabel, heroMuted]}
              >
                {metric.label}
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[
                  componentStyles.heroStatValue,
                  { color: colors.onPrimary },
                ]}
              >
                {metric.value}
                <Text
                  disableTranslation
                  style={[
                    componentStyles.heroStatCurrency,
                    { color: colors.onPrimary },
                  ]}
                >
                  {" "}
                  {currency}
                </Text>
              </Text>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[componentStyles.heroStatLabel, heroMuted]}
              >
                {metric.hint}
              </Text>
            </View>
          ))}
        </View>
      </HeroBand>

      <HeroOverlap style={componentStyles.body}>
        <Card style={componentStyles.card}>
          {positions.map((position, index) => {
            const paid = position.payoutStatus === "PAID";
            const roundDetails = position.roundDetails;
            const openDetails = roundDetails
              ? () =>
                  router.push({
                    pathname: "/equb/round-details",
                    params: {
                      tenantId,
                      participationId: position.cycleParticipationId,
                    },
                  })
              : undefined;
            return (
              <View
                key={position.cycleParticipationId}
                style={[
                  componentStyles.payoutPosition,
                  index > 0 && {
                    borderTopColor: colors.outlineVariant,
                    borderTopWidth: StyleSheet.hairlineWidth,
                    paddingTop: 12,
                  },
                ]}
              >
                {index === 0 || openDetails ? (
                  <View style={componentStyles.cardHead}>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.cardTitle,
                        { color: colors.onSurface },
                      ]}
                    >
                      {index === 0
                        ? translateKey(en.equb.memberOverview.yourPayoutDetails)
                        : ""}
                    </Text>
                    {openDetails ? (
                      <Pressable
                        accessibilityRole="button"
                        hitSlop={8}
                        onPress={openDetails}
                        style={componentStyles.link}
                      >
                        <Text
                          disableTranslation
                          style={[
                            componentStyles.linkText,
                            { color: colors.primary },
                          ]}
                        >
                          {translateKey(en.equb.memberOverview.viewDetails)}
                        </Text>
                        <ChevronRight size={15} color={colors.primary} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                <View style={componentStyles.payoutRow}>
                  <IconTile
                    icon={Gift}
                    tone={paid ? "success" : "warning"}
                    size={46}
                  />
                  <View style={componentStyles.payoutText}>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.factLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {translateKey(en.equb.memberOverview.winningRound)}
                    </Text>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.payoutRound,
                        { color: colors.onSurface },
                      ]}
                    >
                      {position.turnNo
                        ? i18n.t(
                            translateKey(en.equb.memberOverview.roundNumber),
                            { number: position.turnNo },
                          )
                        : i18n.t(
                            translateKey(en.equb.memberOverview.notAssigned),
                          )}
                    </Text>
                  </View>
                  <Pill
                    tone={paid ? "success" : "neutral"}
                    label={translateKey(
                      paid
                        ? en.equb.memberOverview.payoutPaid
                        : en.equb.memberOverview.payoutPending,
                    )}
                  />
                </View>
                <View style={componentStyles.payoutFacts}>
                  <View
                    style={[
                      componentStyles.payoutFact,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.outlineVariant,
                      },
                    ]}
                  >
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.factLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {translateKey(en.equb.memberOverview.position)}
                    </Text>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.factValue,
                        { color: colors.onSurface },
                      ]}
                    >
                      #{position.participationNo}
                    </Text>
                  </View>
                  <View
                    style={[
                      componentStyles.payoutFact,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.outlineVariant,
                      },
                    ]}
                  >
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.factLabel,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {translateKey(
                        roundDetails
                          ? en.equb.memberOverview.expectedPayout
                          : en.equb.memberOverview.payoutStatus,
                      )}
                    </Text>
                    <Text
                      disableTranslation
                      numberOfLines={1}
                      style={[
                        componentStyles.factValue,
                        { color: colors.onSurface },
                      ]}
                    >
                      {roundDetails
                        ? amountNumber(
                            Number(roundDetails.expectedPayoutAmount),
                          )
                        : translateKey(
                            paid
                              ? en.equb.memberOverview.payoutPaid
                              : en.equb.memberOverview.payoutPending,
                          )}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </Card>

        <Card style={componentStyles.card}>
          <View style={componentStyles.cardHead}>
            <Text
              disableTranslation
              style={[componentStyles.cardTitle, { color: colors.onSurface }]}
            >
              {translateKey(en.equb.memberOverview.yourRounds)}
            </Text>
            <Text
              disableTranslation
              style={[componentStyles.meta, { color: colors.onSurfaceVariant }]}
            >
              {i18n.t(translateKey(en.equb.memberOverview.roundsOfTotal), {
                paid: roundsPaid,
                total: roundsTotal,
              })}
            </Text>
          </View>
          {showRoundBlocks ? (
            <View style={componentStyles.blocks}>
              {Array.from({ length: roundsTotal }, (_, index) => {
                const roundNo = index + 1;
                const isPaid = isRoundPaid(roundNo);
                const due = dueRounds.get(roundNo);
                const inProgress =
                  !isPaid &&
                  (due?.status === "IN_REVIEW" ||
                    due?.status === "PARTIALLY_PAID");
                const isPayout = payoutRounds.has(roundNo);
                return (
                  <View
                    key={roundNo}
                    style={[
                      componentStyles.block,
                      {
                        width: `${100 / Math.min(roundsTotal, 10) - 2}%`,
                        backgroundColor: isPaid
                          ? toneColors(theme, "success").fg
                          : inProgress
                            ? "#FCD34D"
                            : colors.outlineVariant,
                        borderColor: isPayout ? colors.primary : "transparent",
                      },
                    ]}
                  />
                );
              })}
            </View>
          ) : (
            <ProgressBar percent={paidPercent} tone="success" />
          )}
          <Text
            disableTranslation
            style={[
              componentStyles.caption,
              { color: colors.onSurfaceVariant },
            ]}
          >
            {i18n.t(
              translateKey(en.equb.memberOverview.roundsRemainingCaption),
              {
                count: roundsRemaining,
              },
            )}
            {showRoundBlocks && payoutRounds.size
              ? ` · ${i18n.t(translateKey(en.equb.memberOverview.payoutRoundOutlined))}`
              : ""}
          </Text>
        </Card>

        <Card style={componentStyles.card}>
          <View style={componentStyles.cardHead}>
            <Text
              disableTranslation
              style={[componentStyles.cardTitle, { color: colors.onSurface }]}
            >
              {translateKey(en.equb.memberOverview.duePayments)}
            </Text>
            {unpaidRounds.length ? (
              <View
                style={[
                  componentStyles.countBadge,
                  { backgroundColor: toneColors(theme, "danger").bg },
                ]}
              >
                <Text
                  disableTranslation
                  style={[
                    componentStyles.countText,
                    { color: toneColors(theme, "danger").fg },
                  ]}
                >
                  {unpaidRounds.length}
                </Text>
              </View>
            ) : null}
          </View>
          {unpaidRounds.length ? (
            unpaidRounds.map(([roundNo, round], index) => {
              const statusKey =
                round.status === "IN_REVIEW"
                  ? en.equb.memberOverview.inReview
                  : round.status === "PARTIALLY_PAID"
                    ? en.equb.memberOverview.partiallyPaid
                    : en.equb.memberOverview.unpaid;
              const tone = dueTone(round.status);
              const due = shortDate(round.dueDate);
              return (
                <View
                  key={roundNo}
                  style={[
                    componentStyles.dueRow,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.outlineVariant,
                    },
                  ]}
                >
                  <IconTile
                    icon={round.status === "IN_REVIEW" ? Hourglass : CalendarX}
                    tone={tone}
                    size={40}
                  />
                  <View style={componentStyles.payoutText}>
                    <Text
                      disableTranslation
                      style={[
                        componentStyles.rowTitle,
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
                      numberOfLines={1}
                      style={[
                        componentStyles.rowSub,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {[
                        due
                          ? i18n.t(translateKey(en.equb.memberOverview.dueOn), {
                              date: due,
                            })
                          : null,
                        `${amountNumber(round.outstanding)} ${currency}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                  <Pill label={translateKey(statusKey)} tone={tone} />
                </View>
              );
            })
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
        </Card>

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            onOpenCollections({
              cycleId: selectedCycle.cycleId,
              cycleName: selectedCycle.cycleName,
            })
          }
        >
          <Card style={componentStyles.card}>
            <Text
              disableTranslation
              style={[componentStyles.cardTitle, { color: colors.onSurface }]}
            >
              {translateKey(en.equb.memberOverview.openCollections)}
            </Text>
            <View style={componentStyles.dueRow}>
              <IconTile icon={CalendarDays} tone="primary" size={40} />
              <View style={componentStyles.payoutText}>
                <Text
                  disableTranslation
                  style={[
                    componentStyles.rowTitle,
                    { color: colors.onSurface },
                  ]}
                >
                  {selectedCycle.cycleName}
                </Text>
                <Text
                  disableTranslation
                  style={[
                    componentStyles.rowSub,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {translateKey(en.equb.memberOverview.openCollectionsHint)}
                </Text>
              </View>
              <ChevronRight size={18} color={colors.onSurfaceVariant} />
            </View>
          </Card>
        </Pressable>
      </HeroOverlap>
    </ScrollView>
  );
}

const componentStyles = StyleSheet.create({
  scroll: {
    paddingBottom: 16,
  },
  body: {
    paddingHorizontal: 12,
    gap: 8,
  },
  card: { padding: 12, gap: 8, borderRadius: 16 },
  welcome: { fontSize: scale(13) },
  memberName: { fontSize: scale(22), fontFamily: "PlusJakartaSansBold" },
  heroStats: {
    flexDirection: "row",
    marginTop: 10,
  },
  heroStat: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  heroStatDivided: {
    borderLeftWidth: 1,
    borderLeftColor: "rgba(255,255,255,0.25)",
    paddingLeft: 16,
  },
  heroStatLabel: {
    fontSize: scale(11),
  },
  heroStatValue: {
    fontSize: scale(20),
    fontFamily: "PlusJakartaSansBold",
  },
  heroStatCurrency: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansBold",
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  cardTitle: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  meta: { fontSize: scale(11) },
  link: { flexDirection: "row", alignItems: "center", gap: 2 },
  linkText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  factLabel: { fontSize: scale(11) },
  factValue: { fontSize: scale(16), fontFamily: "PlusJakartaSansBold" },
  caption: { fontSize: scale(11) },
  countBadge: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    paddingHorizontal: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  dueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 7,
  },
  rowTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  rowSub: { fontSize: scale(11) },
  payoutPosition: {
    gap: 8,
  },
  payoutRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  payoutText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  payoutRound: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
  payoutFacts: {
    flexDirection: "row",
    gap: 8,
  },
  payoutFact: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  blocks: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
  },
  block: {
    flexGrow: 1,
    height: 28,
    borderRadius: 7,
    borderWidth: 2,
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
  legendOutline: {
    borderWidth: 2,
  },
  legendText: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansMedium",
  },
  dueBody: {
    marginTop: 4,
    paddingBottom: 14,
  },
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
