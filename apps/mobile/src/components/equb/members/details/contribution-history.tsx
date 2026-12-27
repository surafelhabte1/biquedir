import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { IconTile, toneColors } from "@/src/components/ui/design-kit";
import { Check, Clock3, History, X } from "lucide-react-native";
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
        <IconTile icon={History} tone="primary" size={28} />
        <Text
          disableTranslation
          style={[styles.title, { color: colors.onSurface }]}
        >
          {i18n.t(translateKey(en.equb.members.recentContributions))}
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
        <View style={styles.timeline}>
          <View
            style={[styles.track, { backgroundColor: colors.outlineVariant }]}
          />
          {[...latest].reverse().map((item) => {
            const expected = Number(item.expectedAmount ?? 0);
            const recorded = Number(item.recordedAmount ?? 0);
            const lastPayment = item.payments[item.payments.length - 1];
            const paidOn = shortDate(lastPayment?.paidAt);
            const state =
              recorded <= 0
                ? "danger"
                : recorded < expected
                  ? "warning"
                  : "success";
            const tone = toneColors(theme, state);
            const Icon =
              state === "success" ? Check : state === "warning" ? Clock3 : X;
            return (
              <View key={item.obligationId} style={styles.step}>
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor:
                        state === "success" ? tone.fg : colors.surface,
                      borderColor: tone.fg,
                    },
                  ]}
                >
                  <Icon
                    size={14}
                    strokeWidth={3}
                    color={state === "success" ? "#FFFFFF" : tone.fg}
                  />
                </View>
                <Text
                  disableTranslation
                  style={[styles.stepRound, { color: colors.onSurface }]}
                >
                  {item.dueSessionNo ? `R${item.dueSessionNo}` : "—"}
                </Text>
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[styles.stepAmount, { color: tone.fg }]}
                >
                  {recorded > 0
                    ? formatAmount(item.recordedAmount, item.currency)
                    : i18n.t(translateKey(en.equb.members.unpaid))}
                </Text>
                <Text
                  disableTranslation
                  numberOfLines={1}
                  style={[styles.stepDate, { color: colors.onSurfaceVariant }]}
                >
                  {paidOn || " "}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 2,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  title: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
  timeline: {
    flexDirection: "row",
    marginTop: 6,
  },
  track: {
    position: "absolute",
    top: 13,
    left: "10%",
    right: "10%",
    height: 2,
    borderRadius: 1,
  },
  step: { flex: 1, minWidth: 0, alignItems: "center", gap: 3 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  stepRound: { fontSize: scale(11), fontFamily: "PlusJakartaSansBold" },
  stepAmount: { fontSize: scale(9.5), fontFamily: "PlusJakartaSansBold" },
  stepDate: { fontSize: scale(9) },
  muted: { fontSize: scale(11) },
});
