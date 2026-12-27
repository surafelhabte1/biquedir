import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import {
  IconTile,
  toneColors,
  type Tone,
} from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import {
  Clock,
  Gavel,
  HandHeart,
  HeartPulse,
  PartyPopper,
  Receipt,
  type LucideIcon,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { formatDate, type PenaltyFeeCategory } from "./types";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

const formatAmount = (value?: string | number | null) =>
  Number(value ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

// Icon and tone per fee kind; late-contribution penalties get a clock.
export function categoryVisual(category: PenaltyFeeCategory): {
  icon: LucideIcon;
  tone: Tone;
} {
  if (category.type === "PENALTY") {
    return category.reason?.startsWith("Late payment penalty")
      ? { icon: Clock, tone: "danger" }
      : { icon: Gavel, tone: "danger" };
  }
  if (category.type === "ACCIDENT")
    return { icon: HeartPulse, tone: "warning" };
  if (category.type === "DONATION") return { icon: HandHeart, tone: "success" };
  if (category.type === "EVENT") return { icon: PartyPopper, tone: "primary" };
  return { icon: Receipt, tone: "neutral" };
}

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
  const theme = useTheme();
  const { colors } = theme;
  const total = category.members.length;
  const progress = total ? Math.min(paidCount / total, 1) : 0;
  const complete = total > 0 && paidCount >= total;
  const visual = categoryVisual(category);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={tr(en.edir.valueValueValueMembers, {
        value0: typeName,
        value1: category.reason || tr(en.edir.contributions.noReasonGiven),
        value2: total,
      })}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.head}>
        <IconTile icon={visual.icon} tone={visual.tone} size={34} />
        <View style={styles.copy}>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.title, { color: colors.onSurface }]}
          >
            {typeName}
          </Text>
          <Text
            disableTranslation
            numberOfLines={2}
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {tr(en.edir.contributions.reasonMembers, {
              reason:
                category.reason || tr(en.edir.contributions.noReasonGiven),
              count: total.toLocaleString(),
            })}
          </Text>
        </View>
        <Text disableTranslation style={styles.amountLine}>
          <Text
            disableTranslation
            style={[styles.amount, { color: colors.onSurface }]}
          >
            {formatAmount(category.amount)}
          </Text>
          <Text
            disableTranslation
            style={[styles.each, { color: colors.onSurface }]}
          >
            {` ${tr(en.edir.contributions.each)}`}
          </Text>
        </Text>
      </View>

      <View style={styles.meta}>
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.edir.contributions.dueOn, {
            date: formatDate(category.dueDate),
          })}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.edir.contributions.paidCollected, {
            paid: paidCount.toLocaleString(),
            collected: formatAmount(collected),
          })}
        </Text>
      </View>

      <View style={[styles.track, { backgroundColor: colors.surfaceVariant }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${progress * 100}%`,
              backgroundColor: complete
                ? toneColors(theme, "success").fg
                : colors.primary,
            },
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
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  caption: { fontSize: scale(10.5) },
  amountLine: { flexShrink: 0 },
  amount: { fontSize: scale(13), fontFamily: "PlusJakartaSansBold" },
  each: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansSemiBold" },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  track: { height: 5, borderRadius: 5, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 6 },
});
