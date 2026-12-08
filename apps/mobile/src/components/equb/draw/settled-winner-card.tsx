import { Text } from "@/src/components/ui/text";
import { Trophy } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { formatEtb } from "../setup/types";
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
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.primaryContainer, borderColor: colors.primary },
      ]}
    >
      <View style={[styles.position, { backgroundColor: colors.primary }]}>
        <Text disableTranslation style={[styles.positionText, { color: colors.onPrimary }]}>
          {winner.positionNumber}
        </Text>
      </View>
      <View style={styles.copy}>
        <Text disableTranslation style={[styles.name, { color: colors.onSurface }]}>
          {winner.memberName}
        </Text>
        <Text disableTranslation style={[styles.meta, { color: colors.onSurfaceVariant }]}>
          {translateKey(en.equb.draw.winner)} {roundLabel}
          {winner.amount ? ` · ${formatEtb(winner.amount)}` : ""}
        </Text>
      </View>
      <Trophy size={20} color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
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
  name: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  meta: { fontSize: scale(11) },
});
