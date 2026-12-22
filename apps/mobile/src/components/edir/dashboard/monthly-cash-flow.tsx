import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { DashboardCard, DashboardEmpty } from "./dashboard-card";
import type { EdirDashboard } from "./dashboard-data";
import { financialMonth, money, useToneColors } from "./format";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

function YearTotal({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.total, { borderColor: colors.outlineVariant }]}>
      <Text
        disableTranslation
        style={[styles.caption, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text disableTranslation style={[styles.totalValue, { color }]}>
        {value}
      </Text>
    </View>
  );
}

function SeriesRow({
  label,
  value,
  fill,
  color,
}: {
  label: string;
  value: string;
  fill: number;
  color: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.series}>
      <Text
        disableTranslation
        style={[styles.seriesLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <View style={[styles.track, { backgroundColor: colors.surfaceVariant }]}>
        <View
          style={[styles.bar, { width: `${fill}%`, backgroundColor: color }]}
        />
      </View>
      <Text
        disableTranslation
        style={[styles.seriesValue, { color: colors.onSurface }]}
      >
        {value}
      </Text>
    </View>
  );
}

// Collapsible: year totals plus income vs expenses per month (bars scaled to the largest).
export function MonthlyCashFlow({ dashboard }: { dashboard: EdirDashboard }) {
  const { colors } = useTheme();
  const incomeColor = useToneColors("green").fg;
  const expenseColor = colors.error;
  const months = dashboard.monthlyFinancialTotals;
  const largest = Math.max(
    1,
    ...months.flatMap((item) => [
      Number(item.income) || 0,
      Number(item.expenses) || 0,
    ]),
  );
  const capital =
    (Number(dashboard.yearIncomeTotal) || 0) -
    (Number(dashboard.yearExpenseTotal) || 0);
  const fill = (value: number) =>
    value === 0 ? 0 : Math.max(2, (value / largest) * 100);
  // Collapsed by default; the header keeps the year-to-date capital visible.
  const [expanded, setExpanded] = useState(false);

  return (
    <DashboardCard
      title={translateKey(en.edir.dashboard.monthlyCashFlow)}
      compact
      description={
        expanded
          ? undefined
          : `Available capital (year to date): ${money(capital.toFixed(2))}`
      }
      expanded={expanded}
      onToggle={() => setExpanded((value) => !value)}
    >
      <View style={styles.totals}>
        <YearTotal
          label={translateKey(en.edir.dashboard.yearIncome)}
          value={money(dashboard.yearIncomeTotal ?? "0")}
          color={incomeColor}
        />
        <YearTotal
          label={translateKey(en.edir.dashboard.yearExpenses)}
          value={money(dashboard.yearExpenseTotal ?? "0")}
          color={expenseColor}
        />
        <YearTotal
          label={translateKey(en.edir.dashboard.availableCapitalYearToDate)}
          value={money(capital.toFixed(2))}
          color={capital < 0 ? colors.error : colors.onSurface}
        />
      </View>
      {months.length ? (
        months.map((item) => {
          const income = Number(item.income) || 0;
          const expenses = Number(item.expenses) || 0;
          return (
            <View
              key={item.month}
              accessibilityLabel={i18n.t(
                translateKey(en.edir.valueIncomeValueExpensesValue),
                {
                  value0: financialMonth(item.month),
                  value1: money(item.income),
                  value2: money(item.expenses),
                },
              )}
              style={[styles.month, { borderColor: colors.outlineVariant }]}
            >
              <Text
                disableTranslation
                style={[styles.monthTitle, { color: colors.onSurface }]}
              >
                {financialMonth(item.month)}
              </Text>
              <SeriesRow
                label={translateKey(
                  en.edir.dashboard.income,
                  "edir.dashboard.income",
                )}
                value={money(item.income)}
                fill={fill(income)}
                color={incomeColor}
              />
              <SeriesRow
                label={translateKey(
                  en.edir.dashboard.expenses,
                  "edir.dashboard.expenses",
                )}
                value={money(item.expenses)}
                fill={fill(expenses)}
                color={expenseColor}
              />
            </View>
          );
        })
      ) : (
        <DashboardEmpty
          title={translateKey(en.edir.dashboard.noFinancialRecords)}
          message={translateKey(
            en.edir.dashboard
              .monthlyIncomeAndExpensesWillAppearHereWhenRecorded,
          )}
        />
      )}
    </DashboardCard>
  );
}

const styles = StyleSheet.create({
  totals: { gap: 6 },
  total: { borderWidth: 1, borderRadius: 10, padding: 8, gap: 2 },
  caption: { fontSize: scale(10) },
  totalValue: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  month: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, gap: 5 },
  monthTitle: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  series: { flexDirection: "row", alignItems: "center", gap: 6 },
  seriesLabel: { width: scale(50), fontSize: scale(10) },
  track: { flex: 1, height: 6, borderRadius: 6, overflow: "hidden" },
  bar: { height: "100%", borderRadius: 8 },
  seriesValue: {
    minWidth: scale(78),
    textAlign: "right",
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
