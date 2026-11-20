import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { EdirDashboard } from "./dashboard-data";
import { money, useToneColors, type DashboardTone } from "./format";

type MetricItem = { label: string; value: number; hint: string; tone: DashboardTone };

function MetricTile({ metric }: { metric: MetricItem }) {
  const { colors } = useTheme();
  const tone = useToneColors(metric.tone);
  return (
    <View style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.outline }]}>
      <View style={[styles.accent, { backgroundColor: tone.bg }]} />
      <Text disableTranslation style={[styles.label, { color: colors.onSurfaceVariant }]}>
        {metric.label}
      </Text>
      <Text disableTranslation style={[styles.value, { color: colors.onSurface }]}>
        {metric.value.toLocaleString()}
      </Text>
      <Text disableTranslation numberOfLines={2} style={[styles.hint, { color: colors.onSurfaceVariant }]}>
        {metric.hint}
      </Text>
    </View>
  );
}

// Summary tiles, two per row.
export function DashboardMetrics({ dashboard }: { dashboard: EdirDashboard }) {
  const metrics: MetricItem[] = [
    { label: "Active members", value: dashboard.activeMembers, hint: `${dashboard.inactiveMembers.toLocaleString()} inactive`, tone: "blue" },
    { label: "Family requests to review", value: dashboard.pendingFamilyRequests, hint: "Awaiting your decision", tone: "violet" },
    { label: "Unpaid Penalty Fees", value: dashboard.openObligations, hint: `${money(dashboard.outstandingAmount)} outstanding`, tone: "amber" },
    { label: "Payments to review", value: dashboard.pendingPaymentReviews, hint: "Member submissions", tone: "blue" },
    { label: "Open cases", value: dashboard.openBenefitCases, hint: "Awaiting follow-up", tone: "green" },
  ];
  return (
    <View accessibilityLabel="EDIR summary" style={styles.grid}>
      {metrics.map((metric) => (
        <MetricTile key={metric.label} metric={metric} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: "45%",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    paddingTop: 16,
    gap: 4,
    overflow: "hidden",
  },
  accent: { position: "absolute", top: 0, left: 0, right: 0, height: 4 },
  label: { fontSize: scale(11) },
  value: { fontSize: scale(20), fontFamily: "PlusJakartaSansBold" },
  hint: { fontSize: scale(10) },
});
