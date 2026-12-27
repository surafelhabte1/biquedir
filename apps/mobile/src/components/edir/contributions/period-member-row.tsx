import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Pill, type Tone } from "@/src/components/ui/design-kit";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import {
  latestPaidDate,
  paymentStatusLabel,
  type Obligation,
  type PaymentRequest,
  type PaymentStatus,
} from "./types";

const tr = (key: string, options?: Record<string, unknown>) =>
  i18n.t(translateKey(key), options);

const formatAmount = (value: number) =>
  value.toLocaleString(undefined, { maximumFractionDigits: 2 });

const statusTones: Record<PaymentStatus, Tone> = {
  PAID: "success",
  PARTIAL: "warning",
  PENDING: "warning",
  UNPAID: "danger",
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

/**
 * A member row inside the grouped "Assigned members" card of a period: avatar,
 * name, member number with a short payment note, and the status pill.
 */
export function PeriodMemberRow({
  obligation,
  status,
  requests,
  first = false,
  last = false,
  onPress,
}: {
  obligation: Obligation;
  status: PaymentStatus;
  requests?: PaymentRequest[];
  /** First row keeps its top corners rounded. */
  first?: boolean;
  /** Last row keeps its bottom corners rounded. */
  last?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const outstanding = Number(obligation.outstandingAmount);
  const requested = (requests ?? []).reduce(
    (sum, request) => sum + Number(request.amount),
    0,
  );

  const note =
    status === "PAID"
      ? tr(en.edir.contributions.paidOn, {
          date: latestPaidDate(obligation),
        })
      : status === "PENDING"
        ? tr(en.edir.contributions.requestAmount, {
            amount: formatAmount(requested),
          })
        : `${formatAmount(outstanding)} ${tr(en.edir.left)}`;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={tr(en.edir.viewValuePaymentDetails, {
        value0: obligation.memberName,
      })}
      onPress={onPress}
      style={[
        styles.row,
        {
          backgroundColor: colors.surface,
          borderColor: colors.outlineVariant,
        },
        !first && styles.squareTop,
        !last && styles.squareBottom,
      ]}
    >
      <View style={styles.content}>
        <View
          style={[styles.avatar, { backgroundColor: colors.primaryContainer }]}
        >
          <Text
            disableTranslation
            style={[styles.avatarText, { color: colors.primary }]}
          >
            {initials(obligation.memberName)}
          </Text>
        </View>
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
            numberOfLines={1}
            style={[styles.caption, { color: colors.onSurfaceVariant }]}
          >
            {`#${obligation.memberNumber} · ${note}`}
          </Text>
        </View>
        <View>
          <Pill
            label={
              status === "PENDING"
                ? tr(en.edir.contributions.inReview)
                : status === "PARTIAL"
                  ? tr(en.edir.contributions.partial)
                  : paymentStatusLabel(status)
            }
            tone={statusTones[status]}
          />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
  },
  squareTop: { borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  squareBottom: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  content: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: scale(13), fontFamily: "PlusJakartaSansSemiBold" },
  caption: { fontSize: scale(11) },
});
