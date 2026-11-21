import { SettingsCard } from "@/src/components/edir/amount-settings/settings-card";
import { Text } from "@/src/components/ui/text";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { formatStatus } from "../../workspace-shared";
import { formatAmount, type EqubContributionHistoryItem } from "../types";

// The latest five saving obligations for a position, newest first.
export function ContributionHistory({
  items,
  loading,
}: {
  items?: EqubContributionHistoryItem[];
  loading: boolean;
}) {
  const { colors } = useTheme();
  const latest = [...(items ?? [])].slice(-5).reverse();

  return (
    <SettingsCard title="Recent contributions" description="The latest five rounds for this position.">
      {loading ? (
        <ActivityIndicator style={{ marginVertical: 12 }} />
      ) : latest.length === 0 ? (
        <Text disableTranslation style={[styles.muted, { color: colors.onSurfaceVariant }]}>
          No contribution history recorded for this position.
        </Text>
      ) : (
        latest.map((item) => (
          <View key={item.obligationId} style={[styles.row, { borderTopColor: colors.outlineVariant }]}>
            <View style={styles.head}>
              <Text disableTranslation style={[styles.due, { color: colors.onSurface }]}>
                {item.dueDate ?? (item.dueSessionNo ? `Session ${item.dueSessionNo}` : "Not scheduled")}
              </Text>
              <Text disableTranslation style={[styles.status, { color: colors.primary }]}>
                {formatStatus(item.status)}
              </Text>
            </View>
            <Text disableTranslation style={[styles.muted, { color: colors.onSurfaceVariant }]}>
              Expected {formatAmount(item.expectedAmount, item.currency)} · Recorded{" "}
              {formatAmount(item.recordedAmount, item.currency)}
            </Text>
            {item.payments.map((payment, index) => (
              <Text
                key={`${payment.paidAt}-${index}`}
                disableTranslation
                style={[styles.muted, { color: colors.onSurfaceVariant }]}
              >
                {formatAmount(payment.amount, item.currency)} · {formatStatus(payment.method)} ·{" "}
                {formatStatus(payment.status)}
              </Text>
            ))}
          </View>
        ))
      )}
    </SettingsCard>
  );
}

const styles = StyleSheet.create({
  row: { gap: 2, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  head: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  due: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  status: { fontSize: scale(11), fontFamily: "PlusJakartaSansSemiBold" },
  muted: { fontSize: scale(11) },
});
