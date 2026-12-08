import i18n from "@/i18n";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import type { PayoutRow } from "../../../../../../packages/contracts/src/equb";
import { formatMoney } from "../workspace-shared";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export function payoutRowStatus(row: PayoutRow) {
  if (row.finished) return "FINISHED";
  if (Number(row.paidAmount) > 0) return "PART_PAID";
  if (row.signedCount >= 4) return "READY_TO_PAY";
  return "AWAITING_SIGNATURES";
}

const statusLabels: Record<string, string> = {
  FINISHED: "Finished",
  PART_PAID: "Part paid",
  READY_TO_PAY: "Ready to pay",
  AWAITING_SIGNATURES: "Awaiting signatures",
  DRAWN: "Drawn",
  SOLD: "Sold",
  TRANSFERRED: "Transferred",
};

export function payoutStatusLabel(value: string) {
  return statusLabels[value] ?? value.replaceAll("_", " ");
}

export function payoutMethodLabel(value: string) {
  if (value === "MOBILE_TRANSFER") return "Mobile transfer";
  if (value === "BRANCH_TRANSFER") return "Branch transfer";
  if (value === "CASH") return "Cash";
  return payoutStatusLabel(value);
}

export function PayoutCard({
  row,
  onPress,
}: {
  row: PayoutRow;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const winner = row.winnerName
    ? [row.winnerName, ...row.winnerCoNames].join(", ")
    : "No winner";
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={i18n.t(translateKey(en.equb.openRoundValuePayout), {
        value0: row.period,
      })}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <View style={styles.top}>
        <Text
          disableTranslation
          style={[styles.round, { color: colors.onSurface }]}
        >
          {translateKey(en.equb.payouts.round, "equb.payouts.round")}{" "}
          {row.period}
        </Text>
        <Text
          disableTranslation
          style={[
            styles.status,
            {
              color: colors.primary,
              backgroundColor: colors.primaryContainer,
            },
          ]}
        >
          {payoutStatusLabel(payoutRowStatus(row))}
        </Text>
      </View>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[styles.winner, { color: colors.onSurface }]}
      >
        {winner}
      </Text>
      <Text
        disableTranslation
        style={[styles.details, { color: colors.onSurfaceVariant }]}
      >
        {payoutStatusLabel(row.decision)} {translateKey(en.equb.payouts.pot)}{" "}
        {formatMoney(row.potAmount, row.currency)}
      </Text>
      <Text
        disableTranslation
        style={[styles.details, { color: colors.onSurfaceVariant }]}
      >
        {translateKey(en.edir.contributions.paid3)}{" "}
        {formatMoney(row.paidAmount, row.currency)}{" "}
        {translateKey(en.equb.payouts.collected)}{" "}
        {formatMoney(row.collectedAmount, row.currency)}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 5,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  round: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  status: {
    overflow: "hidden",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: scale(9),
    fontFamily: "PlusJakartaSansMedium",
  },
  winner: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  details: {
    fontSize: scale(10),
  },
});
