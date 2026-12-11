import { Text } from "@/src/components/ui/text";
import type { PayoutDetail } from "../../../../../../packages/contracts/src/equb";
import { formatMoney } from "../workspace-shared";
import { View } from "react-native";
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
  const { colors } = useTheme();
  const rows = [
    [
      i18n.t(translateKey(en.common.winner)),
      detail.winnerName ?? i18n.t(translateKey(en.equb.payouts.noWinner)),
    ],
    ...(detail.winnerPosition != null
      ? [
          [
            i18n.t(translateKey(en.equb.payouts.position)),
            String(detail.winnerPosition),
          ],
        ]
      : []),
    [
      i18n.t(translateKey(en.common.how)),
      decisionLabels[detail.decision] ?? detail.decision,
    ],
    [
      i18n.t(translateKey(en.equb.payouts.pot)),
      formatMoney(detail.potAmount, detail.currency),
    ],
    [
      i18n.t(translateKey(en.equb.payouts.collected)),
      formatMoney(detail.collectedAmount, detail.currency),
    ],
    [
      i18n.t(translateKey(en.equb.payouts.paidToWinner)),
      formatMoney(detail.paidAmount, detail.currency),
    ],
    [
      i18n.t(translateKey(en.equb.payouts.stillToPay)),
      formatMoney(detail.outstandingAmount, detail.currency),
    ],
    ...(detail.decidedBy
      ? [[i18n.t(translateKey(en.equb.payouts.decidedBy)), detail.decidedBy]]
      : []),
  ];
  return (
    <View
      style={{
        padding: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.outline,
        backgroundColor: colors.surface,
        gap: 10,
      }}
    >
      {rows.map(([label, value]) => (
        <View
          key={label}
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {label}
          </Text>
          <Text
            disableTranslation
            style={{
              color: colors.onSurface,
              fontSize: scale(11),
              fontFamily: "PlusJakartaSansSemiBold",
              textAlign: "right",
              flexShrink: 1,
            }}
          >
            {value}
          </Text>
        </View>
      ))}
      {detail.transferredFromName ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
            paddingTop: 9,
          }}
        >
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(en.equb.payouts.turnMoved)}
          </Text>
          <Text
            disableTranslation
            style={{ color: colors.onSurface, fontSize: scale(11) }}
          >
            {detail.transferredFromName} → {detail.transferredToName ?? "—"}
          </Text>
        </View>
      ) : null}
      {detail.holders.length > 1 ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.outlineVariant,
            paddingTop: 9,
            gap: 5,
          }}
        >
          <Text
            disableTranslation
            style={{ color: colors.onSurfaceVariant, fontSize: scale(11) }}
          >
            {translateKey(en.equb.payouts.sharedBetween)}
          </Text>
          {detail.holders.map((holder) => (
            <Text
              key={holder.name}
              disableTranslation
              style={{ color: colors.onSurface, fontSize: scale(11) }}
            >
              {holder.name} · {Math.round(Number(holder.fraction) * 100)}% ·{" "}
              {formatMoney(holder.amount, detail.currency)}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
