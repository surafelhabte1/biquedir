import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Pill, toneColors } from "@/src/components/ui/design-kit";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { formatDate, formatMonthYear, type ContributionPeriod } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

const formatAmount = (value: number) =>
  value.toLocaleString(undefined, { maximumFractionDigits: 2 });

/**
 * One contribution period. The current (newest) period is a highlighted card
 * with the collected amount up front; earlier periods are compact rows.
 */
export function PeriodCard({
  period,
  collected,
  expected,
  paidCount,
  current = false,
  onPress,
}: {
  period: ContributionPeriod;
  collected: number;
  expected: number;
  paidCount: number;
  /** The newest period: shown large, with its status and per-household amount. */
  current?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const total = period.members.length;
  const ratio = expected > 0 ? Math.min(collected / expected, 1) : 0;
  const percent = Math.round(ratio * 100);
  const complete = expected > 0 && collected >= expected;
  const success = toneColors(theme, "success").fg;
  const perHousehold = Number(period.members[0]?.amount ?? 0);

  const progress = (color: string) => (
    <View style={[styles.track, { backgroundColor: colors.surfaceVariant }]}>
      <View
        style={[
          styles.fill,
          { width: `${ratio * 100}%`, backgroundColor: color },
        ]}
      />
    </View>
  );

  const accessibilityLabel = i18n.t(
    translateKey(en.edir.contributionCollectedValueValueOfValueMembersPaid),
    {
      value0: formatDate(period.dueDate),
      value1: paidCount,
      value2: total,
    },
  );

  if (!current) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor: colors.outlineVariant,
          },
        ]}
      >
        <View style={styles.head}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.title, { color: colors.onSurface }]}
          >
            {formatMonthYear(period.dueDate)}
          </Text>
          <View>
            <Pill label={`${percent}%`} tone="success" />
          </View>
        </View>
        {progress(success)}
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.edir.contributions.periodSummary, {
            collected: formatAmount(collected),
            expected: formatAmount(expected),
            paid: paidCount.toLocaleString(),
            total: total.toLocaleString(),
          })}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[
        styles.card,
        styles.currentCard,
        { backgroundColor: colors.surface, borderColor: colors.primary },
      ]}
    >
      <View style={styles.head}>
        <View style={styles.copy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.currentTitle, { color: colors.onSurface }]}
          >
            {formatMonthYear(period.dueDate)}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {perHousehold > 0
              ? tr(en.edir.contributions.dueAndAmount, {
                  date: formatDate(period.dueDate),
                  amount: formatAmount(perHousehold),
                })
              : tr(en.edir.contributions.dueOn, {
                  date: formatDate(period.dueDate),
                })}
          </Text>
        </View>
        <View>
          <Pill
            label={tr(
              complete
                ? en.edir.contributions.collected2
                : en.edir.contributions.collecting,
            )}
            tone={complete ? "success" : "warning"}
          />
        </View>
      </View>

      <View style={styles.stats}>
        <View style={styles.copy}>
          <Text
            disableTranslation
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.edir.contributions.collected2)}
          </Text>
          <Text disableTranslation numberOfLines={1}>
            <Text
              disableTranslation
              style={[styles.bigValue, { color: colors.primary }]}
            >
              {formatAmount(collected)}
            </Text>
            <Text
              disableTranslation
              style={[styles.ofValue, { color: colors.onSurfaceVariant }]}
            >
              {` ${tr(en.edir.contributions.of)} ${formatAmount(expected)}`}
            </Text>
          </Text>
        </View>
        <View style={styles.right}>
          <Text
            disableTranslation
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.edir.contributions.paidMembers)}
          </Text>
          <Text
            disableTranslation
            style={[styles.value, { color: colors.onSurface }]}
          >
            {`${paidCount.toLocaleString()} / ${total.toLocaleString()}`}
          </Text>
        </View>
      </View>

      {progress(colors.primary)}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  currentCard: {
    borderWidth: 1.5,
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: {
    flex: 1,
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  currentTitle: { fontSize: scale(14.5), fontFamily: "PlusJakartaSansBold" },
  caption: { fontSize: scale(10.5) },
  stats: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
  },
  right: { alignItems: "flex-end", gap: 2 },
  bigValue: { fontSize: scale(17), fontFamily: "PlusJakartaSansBold" },
  ofValue: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  value: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  track: { height: 6, borderRadius: 6, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 6 },
});
