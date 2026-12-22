import { Text } from "@/src/components/ui/text";
import { OverviewViewToggle } from "@/src/components/common/overview-view-toggle";
import { useOverviewViewStore } from "@/src/store/overview-view.store";
import {
  CheckCircle2,
  CreditCard,
  FileText,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { StyleSheet, View } from "react-native";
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
  // Display only: true when the number is work waiting for the admin.
  // It tints the value and border and shows a dot; it never changes a figure.
  attention?: boolean;
};

function MetricTile({
  metric,
  view,
}: {
  metric: MetricItem;
  view: "grid" | "list";
}) {
  const { colors } = useTheme();
  const Icon = metric.icon;
  const highlighted = Boolean(metric.attention);
  const valueText = metric.value.toLocaleString();

  const iconSection = (
    <View
      style={[
        styles.iconSection,
        view === "list" ? styles.listIconSection : undefined,
        { backgroundColor: colors.primaryContainer },
      ]}
    >
      <View
        style={[
          styles.icon,
          view === "list" ? styles.listIcon : undefined,
          { backgroundColor: colors.surface },
        ]}
      >
        <Icon
          size={view === "list" ? 13 : 15}
          color={colors.primary}
          strokeWidth={2.2}
        />
      </View>
    </View>
  );
  const body = (
    <View style={[styles.body, view === "list" ? styles.listBody : undefined]}>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[
          styles.value,
          view === "list" ? styles.listValue : undefined,
          { color: highlighted ? colors.primary : colors.onSurface },
        ]}
      >
        {valueText}
      </Text>
      <Text
        disableTranslation
        numberOfLines={2}
        style={[
          styles.label,
          view === "list" ? styles.listLabel : undefined,
          { color: colors.onSurface },
        ]}
      >
        {metric.label}
      </Text>
    </View>
  );
  const hint = (
    <View
      style={[
        styles.hintBadge,
        view === "list" ? styles.listHintBadge : undefined,
        { backgroundColor: colors.surfaceVariant },
      ]}
    >
      <Text
        disableTranslation
        numberOfLines={2}
        style={[styles.hint, { color: colors.onSurfaceVariant }]}
      >
        {metric.hint}
      </Text>
    </View>
  );

  return (
    <View
      accessible
      accessibilityLabel={i18n.t(translateKey(en.edir.valueValueValue), {
        value0: metric.label,
        value1: valueText,
        value2: metric.hint,
      })}
      style={[
        styles.tile,
        view === "grid" ? styles.tileGrid : styles.tileList,
        {
          backgroundColor: colors.surface,
          borderColor: highlighted ? colors.primary : colors.primary,
        },
      ]}
    >
      {highlighted && view === "grid" ? (
        <View style={[styles.dot, { backgroundColor: colors.primary }]} />
      ) : null}

      {view === "grid" ? (
        <>
          <View
            style={[
              styles.summary,
              highlighted ? styles.summaryWithAttention : undefined,
            ]}
          >
            {iconSection}
            {body}
          </View>
          {hint}
        </>
      ) : (
        <View
          style={[
            styles.listContent,
            highlighted ? styles.listContentWithAttention : undefined,
          ]}
        >
          <View style={styles.summary}>
            {iconSection}
            {body}
          </View>
          {hint}
        </View>
      )}
    </View>
  );
}

// Summary tiles, wrapping to fill each row.
export function DashboardMetrics({ dashboard }: { dashboard: EdirDashboard }) {
  const view = useOverviewViewStore((state) => state.view);
  const metrics: MetricItem[] = [
    {
      label: translateKey(en.edir.dashboard.activeMembers),
      value: dashboard.activeMembers,
      hint: i18n.t(translateKey(en.edir.valueInactive), {
        value0: dashboard.inactiveMembers.toLocaleString(),
      }),
      icon: UsersRound,
    },
    {
      label: translateKey(en.edir.dashboard.familyRequestsToReview),
      value: dashboard.pendingFamilyRequests,
      hint: translateKey(en.edir.dashboard.awaitingYourDecision),
      icon: FileText,
      attention: dashboard.pendingFamilyRequests > 0,
    },
    {
      label: translateKey(en.edir.unpaidPenaltyFees),
      value: dashboard.openObligations,
      hint: i18n.t(translateKey(en.edir.valueOutstanding), {
        value0: money(dashboard.outstandingAmount),
      }),
      icon: Wallet,
      attention: dashboard.openObligations > 0,
    },
    {
      label: translateKey(en.edir.dashboard.paymentsToReview),
      value: dashboard.pendingPaymentReviews,
      hint: translateKey(en.edir.dashboard.memberSubmissions),
      icon: CreditCard,
      attention: dashboard.pendingPaymentReviews > 0,
    },
    {
      label: translateKey(en.edir.dashboard.openCases),
      value: dashboard.openBenefitCases,
      hint: translateKey(en.edir.dashboard.awaitingFollowUp),
      icon: CheckCircle2,
      attention: dashboard.openBenefitCases > 0,
    },
  ];
  const metricRows = Array.from(
    { length: Math.ceil(metrics.length / 2) },
    (_, index) => metrics.slice(index * 2, index * 2 + 2),
  );
  return (
    <View
      accessibilityLabel={i18n.t(translateKey(en.edir.dashboard.edirSummary))}
      style={styles.container}
    >
      <View style={styles.viewToggleHeader}>
        <OverviewViewToggle />
      </View>
      {view === "grid" ? (
        <View style={styles.grid}>
          {metricRows.map((row, rowIndex) => (
            <View key={`metric-row-${rowIndex}`} style={styles.gridRow}>
              {row.map((metric) => (
                <MetricTile
                  key={metric.label}
                  metric={metric}
                  view="grid"
                />
              ))}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.list}>
          {metrics.map((metric) => (
            <MetricTile key={metric.label} metric={metric} view="list" />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  viewToggleHeader: { alignItems: "flex-end" },
  grid: { gap: 8 },
  gridRow: { flexDirection: "row", gap: 8 },
  list: { gap: 8 },
  tile: {
    minHeight: 100,
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    overflow: "hidden",
  },
  tileGrid: { flex: 1 },
  tileList: {
    width: "100%",
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    padding: 6,
  },
  dot: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  summary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  summaryWithAttention: { paddingRight: 10 },
  listContent: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  listContentWithAttention: { paddingRight: 10 },
  iconSection: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  listIconSection: {
    width: 30,
    height: 30,
    borderRadius: 9,
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  listIcon: {
    width: 24,
    height: 24,
    borderRadius: 8,
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  listBody: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    gap: 6,
  },
  value: {
    fontSize: scale(20),
    lineHeight: scale(24),
    letterSpacing: -0.3,
    fontFamily: "PlusJakartaSansBold",
  },
  listValue: {
    fontSize: scale(18),
    lineHeight: scale(22),
  },
  label: {
    fontSize: scale(10.5),
    lineHeight: scale(14),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  listLabel: {
    fontSize: scale(10),
    lineHeight: scale(13),
    flexShrink: 1,
  },
  hint: {
    fontSize: scale(10),
    lineHeight: scale(12),
    textAlign: "left",
  },
  hintBadge: {
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  listHintBadge: {
    alignSelf: "stretch",
    justifyContent: "center",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
});
