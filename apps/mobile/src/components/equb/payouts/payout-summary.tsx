import { Text } from "@/src/components/ui/text";
import type { PayoutDetail } from "../../../../../../packages/contracts/src/equb";
import { formatMoney } from "../workspace-shared";
import { StyleSheet, View } from "react-native";
import { Trophy } from "lucide-react-native";
import { ProgressBar, toneColors } from "@/src/components/ui/design-kit";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import i18n from "@/i18n";

const decisionLabels: Record<string, string> = {
  DRAWN: i18n.t(translateKey(en.equb.payouts.drawn)),
  SOLD: i18n.t(translateKey(en.equb.payouts.sold)),
  TRANSFERRED: i18n.t(translateKey(en.equb.payouts.transferred)),
};

export function PayoutSummary({ detail }: { detail: PayoutDetail }) {
  const theme = useTheme();
  const { colors } = theme;
  const muted = { color: colors.onPrimary, opacity: 0.82 };
  const pot = Number(detail.potAmount);
  const paidPercent = pot > 0 ? (Number(detail.paidAmount) / pot) * 100 : 0;
  const stats = [
    [
      i18n.t(translateKey(en.equb.payouts.collectedLabel)),
      formatMoney(detail.collectedAmount, detail.currency),
      colors.onSurface,
    ],
    [
      i18n.t(translateKey(en.equb.payouts.paidToWinner)),
      formatMoney(detail.paidAmount, detail.currency),
      toneColors(theme, "success").fg,
    ],
    [
      i18n.t(translateKey(en.equb.payouts.stillToPay)),
      formatMoney(detail.outstandingAmount, detail.currency),
      Number(detail.outstandingAmount) > 0 ? colors.error : colors.onSurface,
    ],
  ] as const;
  const extraRows = [
    [
      i18n.t(translateKey(en.common.how)),
      decisionLabels[detail.decision] ?? detail.decision,
    ],
    ...(detail.decidedBy
      ? [[i18n.t(translateKey(en.equb.payouts.decidedBy)), detail.decidedBy]]
      : []),
  ];
  return (
    <View
      style={[
        styles.card,
        { borderColor: colors.outlineVariant, backgroundColor: colors.surface },
      ]}
    >
      <View style={[styles.hero, { backgroundColor: colors.primary }]}>
        <View style={styles.heroRow}>
          <View style={styles.trophy}>
            <Trophy size={22} color={colors.onPrimary} />
          </View>
          <View style={styles.heroText}>
            <Text disableTranslation style={[styles.heroLabel, muted]}>
              {i18n.t(translateKey(en.common.winner))}
              {detail.winnerPosition != null
                ? ` · ${i18n.t(translateKey(en.equb.payouts.position))} ${detail.winnerPosition}`
                : ""}
            </Text>
            <Text
              disableTranslation
              numberOfLines={2}
              style={[styles.heroName, { color: colors.onPrimary }]}
            >
              {detail.winnerName ??
                i18n.t(translateKey(en.equb.payouts.noWinner))}
            </Text>
          </View>
        </View>
        <ProgressBar percent={paidPercent} onHero />
      </View>
      <View style={styles.stats}>
        {stats.map(([label, value, color]) => (
          <View key={label} style={styles.stat}>
            <Text
              disableTranslation
              numberOfLines={2}
              style={[styles.statLabel, { color: colors.onSurfaceVariant }]}
            >
              {label}
            </Text>
            <Text
              disableTranslation
              numberOfLines={1}
              style={[styles.statValue, { color }]}
            >
              {value}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.rows}>
        {extraRows.map(([label, value]) => (
          <View
            key={label}
            style={[styles.row, { borderTopColor: colors.outlineVariant }]}
          >
            <Text
              disableTranslation
              style={[styles.rowLabel, { color: colors.onSurfaceVariant }]}
            >
              {label}
            </Text>
            <Text
              disableTranslation
              style={[styles.rowValue, { color: colors.onSurface }]}
            >
              {value}
            </Text>
          </View>
        ))}
        {detail.transferredFromName ? (
          <View style={[styles.row, { borderTopColor: colors.outlineVariant }]}>
            <Text
              disableTranslation
              style={[styles.rowLabel, { color: colors.onSurfaceVariant }]}
            >
              {translateKey(en.equb.payouts.turnMoved)}
            </Text>
            <Text
              disableTranslation
              style={[styles.rowValue, { color: colors.onSurface }]}
            >
              {detail.transferredFromName} → {detail.transferredToName ?? "—"}
            </Text>
          </View>
        ) : null}
        {detail.holders.length > 1 ? (
          <View
            style={[
              styles.row,
              styles.holders,
              { borderTopColor: colors.outlineVariant },
            ]}
          >
            <Text
              disableTranslation
              style={[styles.rowLabel, { color: colors.onSurfaceVariant }]}
            >
              {translateKey(en.equb.payouts.sharedBetween)}
            </Text>
            {detail.holders.map((holder) => (
              <View key={holder.name} style={styles.holder}>
                <Text
                  disableTranslation
                  style={[styles.holderName, { color: colors.onSurface }]}
                >
                  {holder.name}
                </Text>
                <Text
                  disableTranslation
                  style={[styles.rowValue, { color: colors.onSurface }]}
                >
                  {Math.round(Number(holder.fraction) * 100)}% ·{" "}
                  {formatMoney(holder.amount, detail.currency)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 18,
    overflow: "hidden",
  },
  hero: {
    padding: 12,
    gap: 8,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  trophy: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  heroText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroLabel: {
    fontSize: scale(10.5),
  },
  heroName: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
  stats: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  stat: {
    flex: 1,
    minWidth: 0,
    gap: 1,
    alignItems: "center",
  },
  statLabel: {
    fontSize: scale(9.5),
    lineHeight: scale(13),
    textAlign: "center",
  },
  statValue: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "center",
  },
  rows: {
    paddingHorizontal: 12,
    paddingBottom: 2,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 6,
  },
  rowLabel: {
    fontSize: scale(11),
  },
  rowValue: {
    flexShrink: 1,
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "right",
  },
  holders: {
    flexDirection: "column",
    gap: 4,
  },
  holder: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  holderName: {
    flex: 1,
    fontSize: scale(11),
  },
});
