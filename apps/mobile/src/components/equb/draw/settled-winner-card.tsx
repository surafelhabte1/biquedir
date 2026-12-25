import { Text } from "@/src/components/ui/text";
import { Trophy } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { formatEtb } from "../setup/types";
import { toneColors } from "@/src/components/ui/design-kit";
import type { RoundWinner } from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// A drawn round keeps showing its winner until another round is chosen.
export function SettledWinnerCard({
  winner,
  roundLabel,
}: {
  winner: RoundWinner;
  roundLabel: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const gold = toneColors(theme, "warning");
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.primary, borderColor: colors.primary },
      ]}
    >
      <View
        style={[styles.position, { backgroundColor: "rgba(255,255,255,0.18)" }]}
      >
        <Text
          disableTranslation
          style={[styles.positionText, { color: colors.onPrimary }]}
        >
          #{winner.positionNumber}
        </Text>
      </View>
      <View style={styles.copy}>
        <Text
          disableTranslation
          style={[styles.name, { color: colors.onPrimary }]}
        >
          {winner.memberName}
        </Text>
        <Text
          disableTranslation
          style={[styles.meta, { color: colors.onPrimary, opacity: 0.85 }]}
        >
          {translateKey(en.equb.draw.winner)} {roundLabel}
          {winner.amount ? ` · ${formatEtb(winner.amount)}` : ""}
        </Text>
      </View>
      <View style={[styles.trophy, { backgroundColor: gold.bg }]}>
        <Trophy size={20} color={gold.fg} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
  },
  position: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  positionText: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
  copy: { flex: 1, gap: 2 },
  trophy: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  meta: { fontSize: scale(11) },
});
