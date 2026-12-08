import { Text } from "@/src/components/ui/text";
import { CalendarClock } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { scale } from "react-native-size-matters";
import type { EdirDashboard } from "./dashboard-data";
import { formatDate, useToneColors } from "./format";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

// Shown when the EDIR plan expires within 10 days, as on the web.
export function SubscriptionExpiryBanner({ expiry }: { expiry: EdirDashboard["subscriptionExpiry"] }) {
  const tone = useToneColors("amber");
  const days = expiry?.daysRemaining;
  if (!expiry || typeof days !== "number" || days < 0 || days > 10) return null;
  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: tone.bg }]}>
      <CalendarClock size={20} color={tone.fg} />
      <View style={styles.copy}>
        <Text disableTranslation style={[styles.title, { color: tone.fg }]}>
          {translateKey(en.edir.dashboard.edirPlanExpiresIn)} {days} {days === 1 ? "day" : "days"}
        </Text>
        <Text disableTranslation style={[styles.body, { color: tone.fg }]}>
          {translateKey(
            en.edir.dashboard.planPeriodEnds,
          )} {formatDate(expiry.expiresAt)}{translateKey(en.edir.dashboard.renewItFromTheWebPortalsSubscriptionPage)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, padding: 12 },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  body: { fontSize: scale(11), lineHeight: scale(16) },
});
