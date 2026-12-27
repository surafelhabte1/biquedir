import { Text } from "@/src/components/ui/text";
import { IconTile, type Tone } from "@/src/components/ui/design-kit";
import { router, type Href } from "expo-router";
import {
  Gavel,
  HandHeart,
  ReceiptText,
  UsersRound,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { EdirDashboard } from "./dashboard-data";
import { money } from "./format";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

type MetricItem = {
  label: string;
  value: number;
  hint: string;
  icon: LucideIcon;
  tone: Tone;
  onPress: () => void;
};

const openContributionTab = (tab: "contributions" | "penalty-fees") =>
  router.navigate({ pathname: "/edir/contribution", params: { tab } } as Href);

function MetricTile({ metric }: { metric: MetricItem }) {
  const { colors } = useTheme();
  const value = metric.value.toLocaleString();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${metric.label}: ${value}. ${metric.hint}`}
      onPress={metric.onPress}
      style={[
        styles.tile,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <IconTile icon={metric.icon} tone={metric.tone} size={36} />
      <View style={styles.copy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.value, { color: colors.onSurface }]}
        >
          {value}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.label, { color: colors.onSurfaceVariant }]}
        >
          {metric.label}
        </Text>
      </View>
    </Pressable>
  );
}

/** The four work queues as a 2×2 grid; each tile opens its list. */
export function DashboardMetrics({ dashboard }: { dashboard: EdirDashboard }) {
  const t = (key: string, opts?: Record<string, unknown>) =>
    i18n.t(translateKey(key), opts);
  const metrics: MetricItem[] = [
    {
      label: t(en.edir.dashboard.paymentsToReview),
      value: dashboard.pendingPaymentReviews,
      hint: t(en.edir.dashboard.memberSubmissions),
      icon: ReceiptText,
      tone: "warning",
      onPress: () => openContributionTab("contributions"),
    },
    {
      label: t(en.edir.dashboard.familyRequests),
      value: dashboard.pendingFamilyRequests,
      hint: t(en.edir.dashboard.awaitingYourDecision),
      icon: UsersRound,
      tone: "primary",
      onPress: () => router.push("/edir/members" as Href),
    },
    {
      label: t(en.edir.unpaidPenaltyFees),
      value: dashboard.openObligations,
      hint: t(en.edir.valueOutstanding, {
        value0: money(dashboard.outstandingAmount),
      }),
      icon: Gavel,
      tone: "danger",
      onPress: () => openContributionTab("penalty-fees"),
    },
    {
      label: t(en.edir.dashboard.openCases),
      value: dashboard.openBenefitCases,
      hint: t(en.edir.dashboard.awaitingFollowUp),
      icon: HandHeart,
      tone: "primary",
      onPress: () => router.navigate("/edir/events-support" as Href),
    },
  ];
  return (
    <View
      accessibilityLabel={t(en.edir.dashboard.edirSummary)}
      style={styles.grid}
    >
      {[metrics.slice(0, 2), metrics.slice(2, 4)].map((row, index) => (
        <View key={index} style={styles.row}>
          {row.map((metric) => (
            <MetricTile key={metric.label} metric={metric} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: 8 },
  row: { flexDirection: "row", gap: 8 },
  tile: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 16,
    padding: 10,
    gap: 10,
  },
  copy: { flex: 1, minWidth: 0 },
  value: { fontSize: scale(16), fontFamily: "PlusJakartaSansBold" },
  label: { fontSize: scale(10.5), lineHeight: scale(15) },
});
