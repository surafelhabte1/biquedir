import { Text } from "@/src/components/ui/text";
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

function MetricTile({ metric }: { metric: MetricItem }) {
  const { colors } = useTheme();
  const Icon = metric.icon;
  const highlighted = Boolean(metric.attention);
  const valueText = metric.value.toLocaleString();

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
        {
          backgroundColor: colors.surface,
          borderColor: highlighted ? colors.primary : colors.primary,
        },
      ]}
    >
      {highlighted ? (
        <View style={[styles.dot, { backgroundColor: colors.primary }]} />
      ) : null}

      <View
        style={[
          styles.iconSection,
          { backgroundColor: colors.primaryContainer },
        ]}
      >
        <View style={[styles.icon, { backgroundColor: colors.surface }]}>
          <Icon size={19} color={colors.primary} strokeWidth={2.2} />
        </View>
      </View>

      <View style={styles.body}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[
            styles.value,
            { color: highlighted ? colors.primary : colors.onSurface },
          ]}
        >
          {valueText}
        </Text>
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.label, { color: colors.onSurface }]}
        >
          {metric.label}
        </Text>
      </View>

      <View
        style={[styles.hintBadge, { backgroundColor: colors.surfaceVariant }]}
      >
        <Text
          disableTranslation
          numberOfLines={2}
          style={[styles.hint, { color: colors.onSurfaceVariant }]}
        >
          {metric.hint}
        </Text>
      </View>
    </View>
  );
}

// Summary tiles, wrapping to fill each row.
export function DashboardMetrics({ dashboard }: { dashboard: EdirDashboard }) {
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
  return (
    <View
      accessibilityLabel={i18n.t(translateKey(en.edir.dashboard.edirSummary))}
      style={styles.grid}
    >
      {metrics.map((metric) => (
        <MetricTile key={metric.label} metric={metric} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 12 },
  tile: {
    flexBasis: "45%",
    flexGrow: 1,
    minHeight: 160,
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderRadius: 20,
    paddingBottom: 14,
    overflow: "hidden",
  },
  dot: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  icon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  iconSection: {
    width: "100%",
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    borderTopLeftRadius: 19,
    borderTopRightRadius: 19,
  },
  body: {
    alignSelf: "stretch",
    alignItems: "center",
    gap: 2,
    marginTop: 12,
    paddingHorizontal: 14,
  },
  value: {
    fontSize: scale(26),
    lineHeight: scale(32),
    letterSpacing: -0.5,
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  label: {
    fontSize: scale(12),
    lineHeight: scale(16),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "center",
  },
  hint: {
    fontSize: scale(10.5),
    lineHeight: scale(14),
    textAlign: "center",
  },
  hintBadge: {
    alignSelf: "center",
    marginTop: 6,
    maxWidth: "100%",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
