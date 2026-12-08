import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { PaymentStatusBadge } from "./payment-status-badge";
import {
  formatEtb,
  latestPaidDate,
  type Obligation,
  type PaymentStatus,
} from "./types";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

export function MemberContributionRow({
  obligation,
  status,
  onPress,
}: {
  obligation: Obligation;
  status: PaymentStatus;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const outstanding = Number(obligation.outstandingAmount);

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={i18n.t(
        translateKey(en.edir.viewValuePaymentDetails),
        { value0: obligation.memberName },
      )}
      onPress={onPress}
      style={[
        styles.row,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <View style={styles.copy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.name, { color: colors.onSurface }]}
        >
          {obligation.memberName}
        </Text>
        <Text
          disableTranslation
          style={[styles.caption, { color: colors.onSurfaceVariant }]}
        >
          #{obligation.memberNumber} {translateKey(en.edir.contributions.paid)}{" "}
          {latestPaidDate(obligation)}
        </Text>
      </View>
      <View style={styles.right}>
        <Text
          disableTranslation
          style={[styles.amount, { color: colors.onSurface }]}
        >
          {formatEtb(obligation.amount)}
        </Text>
        {outstanding > 0 && status !== "UNPAID" ? (
          <Text
            disableTranslation
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {formatEtb(outstanding)} {translateKey(en.edir.left)}
          </Text>
        ) : null}
        <PaymentStatusBadge status={status} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  caption: {
    fontSize: scale(11),
  },
  right: {
    alignItems: "flex-end",
    gap: 4,
  },
  amount: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
});
