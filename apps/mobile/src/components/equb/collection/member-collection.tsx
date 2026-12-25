import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  Chips,
  Pill,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type {
  EqubCollectionRounds,
  EqubRoundGroup,
  EqubRoundMemberRow,
} from "../../../../../../packages/contracts/src/equb/index";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

type MemberStatus = "unpaid" | "review" | "partial" | "paid";
type Filter = "all" | "unpaid" | "review" | "paid";

type MemberRound = {
  round: EqubRoundGroup;
  row: EqubRoundMemberRow;
  status: MemberStatus;
  owed: number;
  expected: number;
  paid: number;
};

const STATUS_TONE: Record<MemberStatus, Tone> = {
  unpaid: "danger",
  review: "warning",
  partial: "warning",
  paid: "success",
};

const STATUS_LABEL: Record<MemberStatus, string> = {
  unpaid: en.equb.memberOverview.unpaid,
  review: en.equb.memberOverview.inReview,
  partial: en.equb.memberOverview.partiallyPaid,
  paid: en.edir.contributions.paid3,
};

const num = (value?: string | null) => Number(value ?? 0) || 0;

const amount = (value: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);

function shortDate(value?: string | null, withYear = false) {
  if (!value) return null;
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(date);
}

function methodLabel(method?: string | null) {
  if (!method) return null;
  if (method === "CASH") return tr(en.common.cash);
  if (method === "MOBILE_TRANSFER")
    return tr(en.equb.memberOverview.mobileTransfer);
  if (method === "BRANCH_TRANSFER")
    return tr(en.equb.memberOverview.branchTransfer);
  return method.replaceAll("_", " ").toLocaleLowerCase();
}

function toMemberRound(
  round: EqubRoundGroup,
  row: EqubRoundMemberRow,
): MemberRound {
  const owed =
    num(row.outstandingAmount) +
    num(row.additionalOutstandingAmount) +
    num(row.penaltyOutstanding);
  const expected = num(row.expectedAmount) + num(row.additionalExpectedAmount);
  const paid = num(row.paidAmount) + num(row.additionalPaidAmount);
  const status: MemberStatus = row.hasPendingRequest
    ? "review"
    : owed <= 0 || row.status === "PAID"
      ? "paid"
      : paid > 0
        ? "partial"
        : "unpaid";
  return { round, row, status, owed, expected, paid };
}

/** Collection tab for a member: what they owe now and their own rounds. */
export function MemberCollection({
  tenantId,
  workspaceId,
  cycleId,
  userId,
  data,
  refreshing,
  onRefresh,
}: {
  tenantId: string;
  workspaceId: string;
  cycleId: string;
  userId: string;
  data: EqubCollectionRounds;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const [filter, setFilter] = useState<Filter>("all");
  const currency = data.currency;

  const rounds = useMemo(
    () =>
      data.rounds
        .slice()
        .sort((a, b) => b.roundNo - a.roundNo)
        .flatMap((round) => {
          const row = round.members.find((member) => member.userId === userId);
          return row ? [toMemberRound(round, row)] : [];
        }),
    [data.rounds, userId],
  );

  // The round being collected now, else the oldest one still owing.
  const owing = rounds.filter(
    (item) => item.owed > 0 && item.status !== "review",
  );
  const focus =
    owing.find((item) => item.round.isCurrent) ?? owing[owing.length - 1];

  const visible = rounds.filter((item) =>
    filter === "all"
      ? true
      : filter === "paid"
        ? item.status === "paid"
        : filter === "review"
          ? item.status === "review"
          : item.status === "unpaid" || item.status === "partial",
  );

  const openRound = (roundNo: number) =>
    router.push({
      pathname: "/equb/collection/round/[roundNo]/member/[userId]",
      params: {
        tenantId,
        workspaceId,
        cycleId,
        roundNo: String(roundNo),
        userId,
      },
    });

  const subtitle = (item: MemberRound) => {
    if (item.status === "paid") {
      return [
        shortDate(item.row.paymentDate)
          ? tr(en.equb.collection.memberPaidOn, {
              date: shortDate(item.row.paymentDate),
            })
          : tr(en.edir.contributions.paid3),
        methodLabel(item.row.paymentMethod),
      ]
        .filter(Boolean)
        .join(" · ");
    }
    if (item.status === "partial") {
      return tr(en.equb.collection.memberPaidOf, {
        paid: amount(item.paid),
        total: amount(item.expected),
      });
    }
    if (item.status === "review") {
      return tr(en.equb.collection.memberPaymentInReview);
    }
    return [shortDate(item.round.dueDate), `${amount(item.owed)} ${currency}`]
      .filter(Boolean)
      .join(" · ");
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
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
      <View style={[styles.hero, { backgroundColor: colors.primary }]}>
        <View style={styles.heroCircle} />
        <View style={styles.heroTag}>
          <Text
            disableTranslation
            style={[styles.heroTagText, { color: colors.primary }]}
          >
            {focus
              ? tr(en.equb.collection.collectingNowRound, {
                  number: focus.round.roundNo,
                })
              : tr(en.equb.collection.allCaughtUp)}
          </Text>
        </View>
        <View style={styles.heroRow}>
          <View style={styles.heroCopy}>
            <Text disableTranslation style={styles.heroLabel}>
              {tr(en.equb.collection.youOwe)}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={styles.heroAmount}
            >
              {amount(focus?.owed ?? 0)} {currency}
            </Text>
          </View>
          {focus?.round.dueDate ? (
            <View style={styles.heroDue}>
              <Text disableTranslation style={styles.heroLabel}>
                {tr(en.equb.collection.due)}
              </Text>
              <Text disableTranslation style={styles.heroDueDate}>
                {shortDate(focus.round.dueDate, true)}
              </Text>
            </View>
          ) : null}
        </View>
        {focus ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => openRound(focus.round.roundNo)}
            style={[styles.heroButton, { backgroundColor: colors.surface }]}
          >
            <Text
              disableTranslation
              style={[styles.heroButtonText, { color: colors.primary }]}
            >
              {tr(en.equb.collection.reportAPayment)}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Chips
        options={[
          { value: "all", label: tr(en.notifications.all) },
          { value: "unpaid", label: tr(en.equb.memberOverview.unpaid) },
          { value: "review", label: tr(en.equb.memberOverview.inReview) },
          { value: "paid", label: tr(en.edir.contributions.paid3) },
        ]}
        value={filter}
        onChange={setFilter}
      />

      {visible.length ? (
        <View style={styles.list}>
          {visible.map((item) => {
            const tone = toneColors(theme, STATUS_TONE[item.status]);
            return (
              <Pressable
                key={item.round.roundNo}
                accessibilityRole="button"
                onPress={() => openRound(item.round.roundNo)}
                style={[
                  styles.row,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.outlineVariant,
                  },
                ]}
              >
                <View style={[styles.number, { backgroundColor: tone.bg }]}>
                  <Text
                    disableTranslation
                    style={[styles.numberText, { color: tone.fg }]}
                  >
                    {item.round.roundNo}
                  </Text>
                </View>
                <View style={styles.rowCopy}>
                  <Text
                    disableTranslation
                    style={[styles.rowTitle, { color: colors.onSurface }]}
                  >
                    {tr(en.equb.memberOverview.roundNumber, {
                      number: item.round.roundNo,
                    })}
                  </Text>
                  <Text
                    disableTranslation
                    numberOfLines={1}
                    style={[styles.rowSub, { color: colors.onSurfaceVariant }]}
                  >
                    {subtitle(item)}
                  </Text>
                </View>
                <Pill
                  label={tr(STATUS_LABEL[item.status])}
                  tone={STATUS_TONE[item.status]}
                />
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text
          disableTranslation
          style={[styles.empty, { color: colors.onSurfaceVariant }]}
        >
          {rounds.length
            ? tr(en.equb.collection.noRoundsMatchTheseFilters)
            : tr(en.equb.collection.noCollectionRoundsAreAvailableYet)}
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 16, gap: 8 },
  hero: {
    borderRadius: 18,
    padding: 12,
    gap: 6,
    overflow: "hidden",
  },
  heroCircle: {
    position: "absolute",
    right: -60,
    top: -40,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  heroTag: {
    alignSelf: "flex-start",
    backgroundColor: "#FFFFFF",
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroTagText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  heroRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
  },
  heroCopy: { flex: 1, minWidth: 0, gap: 2 },
  heroLabel: { color: "rgba(255,255,255,0.85)", fontSize: scale(11.5) },
  heroAmount: {
    color: "#FFFFFF",
    fontSize: scale(24),
    fontFamily: "PlusJakartaSansBold",
  },
  heroDue: { alignItems: "flex-end", gap: 2 },
  heroDueDate: {
    color: "#FFFFFF",
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  heroButton: {
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  heroButtonText: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
  list: { gap: 6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 14,
  },
  number: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  numberText: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  rowCopy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  rowSub: { fontSize: scale(11) },
  empty: { fontSize: scale(12), textAlign: "center", paddingVertical: 24 },
});
