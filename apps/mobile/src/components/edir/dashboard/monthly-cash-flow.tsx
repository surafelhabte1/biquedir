import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { toneColors } from "@/src/components/ui/design-kit";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { EdirDashboard } from "./dashboard-data";
import { financialMonth, money } from "./format";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

const MONTHS_SHOWN = 6;
const CHART_HEIGHT = 96;

/** "512,400" — whole birr, no currency, for the compact totals row. */
const whole = (value: string | number) =>
  Math.round(Number(value) || 0).toLocaleString("en");

const shortMonth = (key: string) => {
  const date = new Date(`${key}-01T00:00:00.000Z`);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" }).format(
        date,
      )
    : key;
};

function Total({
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
    <View style={styles.total}>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.totalLabel, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.totalValue, { color }]}
      >
        {value}
      </Text>
    </View>
  );
}

// Year totals, then income vs expenses for the latest months as paired bars.
export function MonthlyCashFlow({ dashboard }: { dashboard: EdirDashboard }) {
  const theme = useTheme();
  const { colors } = theme;
  const incomeColor = colors.primary;
  const expenseColor = toneColors(theme, "warning").fg;
  const months = dashboard.monthlyFinancialTotals
    .slice()
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-MONTHS_SHOWN);
  const largest = Math.max(
    1,
    ...months.flatMap((item) => [
      Number(item.income) || 0,
      Number(item.expenses) || 0,
    ]),
  );
  const height = (value: string) => {
    const amount = Number(value) || 0;
    return amount <= 0 ? 0 : Math.max(4, (amount / largest) * CHART_HEIGHT);
  };
  const income = Number(dashboard.yearIncomeTotal) || 0;
  const expenses = Number(dashboard.yearExpenseTotal) || 0;
  const capital = income - expenses;
  const year =
    months[months.length - 1]?.month.slice(0, 4) ??
    String(new Date().getFullYear());

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.head}>
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {tr(en.edir.dashboard.monthlyCashFlow)}
        </Text>
        <Text
          disableTranslation
          style={[styles.meta, { color: colors.onSurfaceVariant }]}
        >
          {year}
        </Text>
      </View>

      <View
        style={[
          styles.totals,
          {
            borderBottomColor: colors.outlineVariant,
          },
        ]}
      >
        <Total
          label={tr(en.edir.dashboard.yearIncome)}
          value={whole(income)}
          color={toneColors(theme, "success").fg}
        />
        <Total
          label={tr(en.edir.dashboard.yearExpenses)}
          value={whole(expenses)}
          color={colors.error}
        />
        <Total
          label={tr(en.edir.dashboard.availableCapital)}
          value={whole(capital)}
          color={capital < 0 ? colors.error : colors.onSurface}
        />
      </View>

      {months.length ? (
        <>
          <View style={styles.chart}>
            {months.map((item) => (
              <View
                key={item.month}
                accessible
                accessibilityLabel={i18n.t(
                  translateKey(en.edir.valueIncomeValueExpensesValue),
                  {
                    value0: financialMonth(item.month),
                    value1: money(item.income),
                    value2: money(item.expenses),
                  },
                )}
                style={styles.column}
              >
                <View style={styles.bars}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: height(item.income),
                        backgroundColor: incomeColor,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.bar,
                      {
                        height: height(item.expenses),
                        backgroundColor: expenseColor,
                      },
                    ]}
                  />
                </View>
                <Text
                  disableTranslation
                  style={[
                    styles.monthLabel,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {shortMonth(item.month)}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.legend}>
            {[
              [tr(en.edir.dashboard.income), incomeColor],
              [tr(en.edir.dashboard.expenses), expenseColor],
            ].map(([label, color]) => (
              <View key={label} style={styles.legendItem}>
                <View style={[styles.swatch, { backgroundColor: color }]} />
                <Text
                  disableTranslation
                  style={[
                    styles.legendText,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {label}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : (
        <Text
          disableTranslation
          style={[styles.legendText, { color: colors.onSurfaceVariant }]}
        >
          {tr(
            en.edir.dashboard
              .monthlyIncomeAndExpensesWillAppearHereWhenRecorded,
          )}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  meta: { fontSize: scale(11) },
  totals: {
    flexDirection: "row",
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderStyle: "dashed",
  },
  total: { flex: 1, minWidth: 0, gap: 2 },
  totalLabel: { fontSize: scale(10.5) },
  totalValue: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  chart: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-around",
    paddingTop: 6,
  },
  column: { alignItems: "center", gap: 6 },
  bars: {
    height: CHART_HEIGHT,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 3,
  },
  bar: { width: 12, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  monthLabel: { fontSize: scale(10.5) },
  legend: { flexDirection: "row", gap: 16 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: scale(10.5) },
});
