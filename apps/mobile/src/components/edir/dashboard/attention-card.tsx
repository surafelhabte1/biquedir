import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { CheckCircle2, ChevronRight } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { DashboardCard } from "./dashboard-card";
import { useToneColors, type DashboardTone } from "./format";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export type AttentionItem = {
  key: string;
  title: string;
  detail: string;
  onPress: () => void;
};

// One "needs attention" queue: count badge, latest records and "View all".
export function AttentionCard({
  label,
  count,
  tone,
  items,
  onViewAll,
}: {
  label: string;
  count: number;
  tone: DashboardTone;
  items: AttentionItem[];
  onViewAll: () => void;
}) {
  const { colors } = useTheme();
  const toneColors = useToneColors(tone);

  return (
    <DashboardCard
      title={label}
      compact
      accessory={
        <View style={[styles.badge, { backgroundColor: toneColors.bg }]}>
          <Text
            disableTranslation
            style={[styles.badgeText, { color: toneColors.fg }]}
          >
            {count.toLocaleString()}
          </Text>
        </View>
      }
      linkLabel={count > 0 ? "View all" : undefined}
      onLinkPress={count > 0 ? onViewAll : undefined}
    >
      {items.length ? (
        items.map((item) => (
          <TouchableOpacity
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={i18n.t(translateKey(en.edir.valueValue), {
              value0: item.title,
              value1: item.detail,
            })}
            onPress={item.onPress}
            style={[styles.row, { borderColor: colors.outlineVariant }]}
          >
            <View style={styles.copy}>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.title, { color: colors.onSurface }]}
              >
                {item.title}
              </Text>
              <Text
                disableTranslation
                numberOfLines={2}
                style={[styles.detail, { color: colors.onSurfaceVariant }]}
              >
                {item.detail}
              </Text>
            </View>
            <ChevronRight size={14} color={colors.onSurfaceVariant} />
          </TouchableOpacity>
        ))
      ) : count > 0 ? (
        <Text
          disableTranslation
          style={[styles.detail, { color: colors.onSurfaceVariant }]}
        >
          {translateKey(
            en.edir.dashboard
              .recordDetailsAreUnavailableOpenTheFullListToReviewThem,
          )}
        </Text>
      ) : (
        <View style={styles.clear}>
          <CheckCircle2 size={14} color={colors.primary} />
          <Text
            disableTranslation
            style={[styles.detail, { color: colors.onSurfaceVariant }]}
          >
            {translateKey(en.edir.dashboard.nothingNeedsAttention)}
          </Text>
        </View>
      )}
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 28,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignItems: "center",
  },
  badgeText: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  copy: { flex: 1, gap: 1 },
  title: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  detail: { fontSize: scale(10), lineHeight: scale(14) },
  clear: { flexDirection: "row", alignItems: "center", gap: 5 },
});
