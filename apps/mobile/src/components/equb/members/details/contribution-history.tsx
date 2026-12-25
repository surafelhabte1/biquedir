import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { Pill, toneColors } from "@/src/components/ui/design-kit";
import { toIsoTimestamp } from "@/src/components/edir/contributions/types";
import { formatAmount, type EqubContributionHistoryItem } from "../types";
import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";

function shortDate(value?: string | null) {
  if (!value) return "";
  const date = new Date(toIsoTimestamp(value));
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : "";
}

// The latest five saving obligations for a position, newest first.
export function ContributionHistory({
  items,
  loading,
}: {
  items?: EqubContributionHistoryItem[];
  loading: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const latest = [...(items ?? [])].slice(-5).reverse();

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
          {i18n.t(translateKey(en.equb.members.recentContributions))}
        </Text>
        <Text
          disableTranslation
          style={[styles.description, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(
            translateKey(en.equb.members.theLatestFiveRoundsForThisPosition),
          )}
        </Text>
      </View>
      {loading ? (
        <ActivityIndicator style={{ marginVertical: 12 }} />
      ) : latest.length === 0 ? (
        <Text
          disableTranslation
          style={[styles.muted, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(
            translateKey(
              en.equb.members.noContributionHistoryRecordedForThisPosition,
            ),
          )}
        </Text>
      ) : (
        latest.map((item, index) => {
          const expected = Number(item.expectedAmount ?? 0);
          const recorded = Number(item.recordedAmount ?? 0);
          const lastPayment = item.payments[item.payments.length - 1];
          const paidOn = shortDate(lastPayment?.paidAt);
          const partial = recorded > 0 && recorded < expected;
          const subtitle =
            recorded > 0
              ? `${i18n.t(translateKey(en.equb.members.statRecorded))}${paidOn ? ` ${paidOn}` : ""}`
              : `${i18n.t(translateKey(en.equb.members.statExpected))} ${formatAmount(item.expectedAmount, item.currency)}`;
          return (
            <View
              key={item.obligationId}
              style={[
                styles.row,
                index < latest.length - 1 && {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.outlineVariant,
                },
              ]}
            >
              <View
                style={[
                  styles.round,
                  { backgroundColor: colors.surfaceVariant },
                ]}
              >
                <Text
                  disableTranslation
                  style={[styles.roundText, { color: colors.onSurfaceVariant }]}
                >
                  {item.dueSessionNo ? `R${item.dueSessionNo}` : "—"}
                </Text>
              </View>
              <Text
                disableTranslation
                numberOfLines={1}
                style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
              >
                {subtitle}
              </Text>
              {recorded > 0 ? (
                <Text
                  disableTranslation
                  style={[
                    styles.amount,
                    {
                      color: partial
                        ? toneColors(theme, "warning").fg
                        : toneColors(theme, "success").fg,
                    },
                  ]}
                >
                  {formatAmount(item.recordedAmount, item.currency)}
                </Text>
              ) : (
                <Pill
                  label={i18n.t(translateKey(en.equb.members.unpaid))}
                  tone="danger"
                />
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 2,
  },
  head: { gap: 2, marginBottom: 6 },
  title: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  description: { fontSize: scale(11) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  round: {
    minWidth: 34,
    borderRadius: 99,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: "center",
  },
  roundText: { fontSize: scale(10.5), fontFamily: "PlusJakartaSansBold" },
  subtitle: { flex: 1, fontSize: scale(11.5) },
  amount: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  muted: { fontSize: scale(11) },
});
