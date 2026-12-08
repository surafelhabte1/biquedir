import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { formatDate, formatEtb, type PenaltyFeeCategory } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export function PenaltyCategoryCard({
  category,
  typeName,
  collected,
  paidCount,
  onPress,
}: {
  category: PenaltyFeeCategory;
  typeName: string;
  collected: number;
  paidCount: number;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const total = category.members.length;
  const progress = total ? paidCount / total : 0;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={i18n.t(translateKey(en.edir.valueValueValueMembers), {
        value0: typeName,
        value1: category.reason || "No reason",
        value2: total,
      })}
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
            {typeName}
          </Text>
          <Text
            disableTranslation
            numberOfLines={2}
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {category.reason ||
              translateKey(en.edir.contributions.noReasonGiven)}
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
            {translateKey(en.edir.contributions.due, "edir.contributions.due")}{" "}
            {formatDate(category.dueDate)}
          </Text>
          <Text
            disableTranslation
            style={[styles.value, { color: colors.onSurface }]}
          >
            {formatEtb(category.amount)}{" "}
            {translateKey(en.edir.contributions.each)}
          </Text>
        </View>
        <View style={styles.right}>
          <Text
            disableTranslation
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {total.toLocaleString()}{" "}
            {translateKey(en.edir.contributions.member)}
            {total === 1 ? "" : "s"} · {formatEtb(collected)}{" "}
            {translateKey(en.edir.contributions.collected)}
          </Text>
          <Text
            disableTranslation
            style={[styles.value, { color: colors.onSurface }]}
          >
            {paidCount.toLocaleString()}/{total.toLocaleString()}{" "}
            {translateKey(en.edir.contributions.paid2)}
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
    gap: 12,
  },
  right: {
    alignItems: "flex-end",
    flexShrink: 1,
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
