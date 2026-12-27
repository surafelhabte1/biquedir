import { Text } from "@/src/components/ui/text";
import { toneColors } from "@/src/components/ui/design-kit";
import { BadgeAlert } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { EdirDashboard } from "./dashboard-data";
import { formatDate } from "./format";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// Shown when the EDIR plan expires within 10 days, as on the web.
export function SubscriptionExpiryBanner({
  expiry,
}: {
  expiry: EdirDashboard["subscriptionExpiry"];
}) {
  const theme = useTheme();
  const tone = toneColors(theme, "warning");
  const days = expiry?.daysRemaining;
  if (!expiry || typeof days !== "number" || days < 0 || days > 10) return null;
  return (
    <View
      accessibilityRole="alert"
      style={[styles.banner, { backgroundColor: tone.bg }]}
    >
      <BadgeAlert size={18} color={tone.fg} />
      <Text disableTranslation style={[styles.body, { color: tone.fg }]}>
        <Text disableTranslation style={styles.title}>
          {i18n.t(
            translateKey(
              days === 1
                ? en.edir.dashboard.expiresInOneDay
                : en.edir.dashboard.expiresInDays,
            ),
            { count: days },
          )}
        </Text>
        {` ${i18n.t(translateKey(en.edir.dashboard.planEndsRenew), {
          date: formatDate(expiry.expiresAt),
        })}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 16,
    padding: 12,
  },
  title: { fontFamily: "PlusJakartaSansBold" },
  body: { flex: 1, fontSize: scale(11.5), lineHeight: scale(17) },
});
