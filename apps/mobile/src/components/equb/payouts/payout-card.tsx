import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import type { PayoutRow } from "../../../../../../packages/contracts/src/equb";
import { formatMoney } from "../workspace-shared";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  ArrowLeftRight,
  CheckCircle2,
  Tag,
  Trophy,
  type LucideIcon,
} from "lucide-react-native";
import {
  IconTile,
  Pill,
  ProgressBar,
  type Tone,
} from "@/src/components/ui/design-kit";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export function payoutRowStatus(row: PayoutRow) {
  if (row.finished) return "FINISHED";
  if (Number(row.paidAmount) > 0) return "PART_PAID";
  // Every required signer has signed, nothing handed over yet.
  if (
    row.requiredSignatureCount > 0 &&
    row.signedCount >= row.requiredSignatureCount
  )
    return "READY_TO_PAY";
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

const statusTones: Record<string, Tone> = {
  FINISHED: "success",
  PART_PAID: "primary",
  READY_TO_PAY: "primary",
  AWAITING_SIGNATURES: "warning",
};

const decisionIcons: Record<string, LucideIcon> = {
  DRAWN: Trophy,
  SOLD: Tag,
  TRANSFERRED: ArrowLeftRight,
};

export function PayoutCard({
  row,
  onPress,
}: {
  row: PayoutRow;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const winner = row.winnerName
    ? [row.winnerName, ...row.winnerCoNames].join(", ")
    : i18n.t(translateKey(en.equb.payouts.noWinner));
  const status = payoutRowStatus(row);
  const tone = statusTones[status] ?? "neutral";
  const pot = Number(row.potAmount);
  const paidPercent = pot > 0 ? (Number(row.paidAmount) / pot) * 100 : 0;
  const Icon = row.finished
    ? CheckCircle2
    : (decisionIcons[row.decision] ?? Trophy);
  const iconTone: Tone = row.finished
    ? "success"
    : row.decision === "DRAWN"
      ? "warning"
      : "primary";
  const position = row.winnerPosition
    ? `${i18n.t(translateKey(en.equb.payouts.position))} #${row.winnerPosition}`
    : null;
  const how = row.finished
    ? i18n.t(translateKey(en.equb.payouts.amountPaid), {
        amount: formatMoney(row.paidAmount, row.currency),
        currency: row.currency,
      })
    : row.decision === "SOLD" && row.transferredToName
      ? i18n.t(translateKey(en.equb.payouts.soldTo), {
          name: row.transferredToName,
        })
      : payoutStatusLabel(row.decision);
  const paid = row.finished
    ? null
    : `${i18n.t(translateKey(en.edir.contributions.paid3))} ${formatMoney(row.paidAmount, row.currency)}`;
  const subtitle = [position, how, paid].filter(Boolean).join(" · ");

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={i18n.t(translateKey(en.equb.openRoundValuePayout), {
        value0: row.period,
      })}
      onPress={onPress}
      android_ripple={{ color: "rgba(8, 126, 164, 0.08)" }}
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.top}>
        <IconTile icon={Icon} tone={iconTone} size={scale(32)} />
        <View style={styles.heading}>
          <Text
            disableTranslation
            numberOfLines={2}
            style={[styles.winner, { color: colors.onSurface }]}
          >
            {`${i18n.t(translateKey(en.equb.payouts.round))} ${row.period} · ${winner}`}
          </Text>
          <Text
            disableTranslation
            numberOfLines={1}
            style={[styles.details, { color: colors.onSurfaceVariant }]}
          >
            {subtitle}
          </Text>
        </View>
        <Pill label={payoutStatusLabel(status)} tone={tone} />
      </View>
      {row.finished || status === "AWAITING_SIGNATURES" ? null : (
        <ProgressBar percent={paidPercent} tone="primary" />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    overflow: "hidden",
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  heading: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  winner: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
  },
  details: {
    fontSize: scale(10.5),
  },
});
