import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  formatDate,
  formatEtb,
  intervalName,
  type ContributionPeriod,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export function PeriodCard({
  period,
  collected,
  expected,
  paidCount,
  onPress,
}: {
  period: ContributionPeriod;
  collected: number;
  expected: number;
  paidCount: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const total = period.members.length;
  const progress = total ? paidCount / total : 0;
  const interval = intervalName(period.interval, period.customIntervalDays);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={i18n.t(
        translateKey(en.edir.contributionCollectedValueValueOfValueMembersPaid),
        {
          value0: formatDate(period.dueDate),
          value1: paidCount,
          value2: total,
        },
      )}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <View style={styles.head}>
        <View style={styles.copy}>
          <Text
            disableTranslation
            style={[styles.title, { color: colors.onSurface }]}
          >
            {formatDate(period.dueDate)}
          </Text>
          <Text
            disableTranslation
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {[
              interval ? `${interval} contribution` : "Contribution period",
              period.periodStart && period.periodEnd
                ? `${formatDate(period.periodStart)} – ${formatDate(period.periodEnd)}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.onSurfaceVariant} />
      </View>

      <View style={styles.stats}>
        <View>
          <Text
            disableTranslation
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.contributions.collected2)}
          </Text>
          <Text
            disableTranslation
            style={[styles.value, { color: colors.onSurface }]}
          >
            {formatEtb(collected)}
          </Text>
          <Text
            disableTranslation
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.contributions.of)} {formatEtb(expected)}
          </Text>
        </View>
        <View style={styles.right}>
          <Text
            disableTranslation
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.contributions.paidMembers)}
          </Text>
          <Text
            disableTranslation
            style={[styles.value, { color: colors.onSurface }]}
          >
            {paidCount.toLocaleString()}/{total.toLocaleString()}
          </Text>
        </View>
      </View>

      <View style={[styles.track, { backgroundColor: colors.surfaceVariant }]}>
        <View
          style={[
            styles.fill,
            { width: `${progress * 100}%`, backgroundColor: colors.primary },
          ]}
        />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
    marginBottom: 10,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
  },
  caption: {
    fontSize: scale(11),
  },
  stats: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  right: {
    alignItems: "flex-end",
  },
  value: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  track: {
    height: 6,
    borderRadius: 6,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 6,
  },
});
