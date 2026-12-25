import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import type { EqubRoundMemberRow } from "../../../../../../packages/contracts/src/equb";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

/** Header card for the payment and penalty forms: who the entry is for. */
export function CollectionMemberSummary({
  member,
  roundLabel,
  amountLabel,
  amount,
}: {
  member: EqubRoundMemberRow;
  roundLabel?: string;
  amountLabel?: string;
  amount?: string;
}) {
  const { colors } = useTheme();
  const name =
    member.personName || translateKey(en.equb.members.nameUnavailable);
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?";
  const positions = i18n.t(translateKey(en.equb.positionValueValue), {
    value0: member.positions.length === 1 ? "" : "s",
    value1: member.positions.join(", "),
  });
  const muted = { color: colors.onPrimary, opacity: 0.82 };

  return (
    <View style={[styles.card, { backgroundColor: colors.primary }]}>
      <View style={styles.avatar}>
        <Text
          disableTranslation
          style={[styles.avatarText, { color: colors.onPrimary }]}
        >
          {initials}
        </Text>
      </View>
      <View style={styles.text}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.name, { color: colors.onPrimary }]}
        >
          {name}
        </Text>
        <Text disableTranslation numberOfLines={2} style={[styles.meta, muted]}>
          {roundLabel ? `${roundLabel} · ${positions}` : positions}
        </Text>
      </View>
      {amount !== undefined ? (
        <View style={styles.amount}>
          {amountLabel ? (
            <Text disableTranslation style={[styles.meta, muted]}>
              {amountLabel}
            </Text>
          ) : null}
          <Text
            disableTranslation
            style={[styles.amountValue, { color: colors.onPrimary }]}
          >
            {amount}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    padding: 14,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  avatarText: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  name: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  meta: {
    fontSize: scale(10.5),
    lineHeight: scale(14),
  },
  amount: {
    alignItems: "flex-end",
    gap: 2,
  },
  amountValue: {
    fontSize: scale(15),
    fontFamily: "PlusJakartaSansBold",
  },
});
