import { Text } from "@/src/components/ui/text";
import { toneColors, type Tone } from "@/src/components/ui/design-kit";
import { router, type Href } from "expo-router";
import { ChevronRight, Ellipsis } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import type { EdirDashboard } from "./dashboard-data";
import { typeLabel } from "./format";
import i18n from "@/i18n";
import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";

const tr = (key: string, opts?: Record<string, unknown>) =>
  i18n.t(translateKey(key), opts);

/** "Tigist Bekele, Getachew Assefa +1" from the latest names and the total. */
function namesSummary(names: string[], total: number) {
  const shown = names.slice(0, 2);
  const extra = Math.max(0, total - shown.length);
  return [
    shown.join(", "),
    extra ? tr(en.edir.dashboard.moreCount, { count: extra }) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function AttentionRow({
  title,
  subtitle,
  tone,
  last,
  onPress,
}: {
  title: string;
  subtitle: string;
  tone: Tone;
  last: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const color = toneColors(theme, tone).fg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      onPress={onPress}
      style={[
        styles.row,
        !last && {
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.outlineVariant,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: color }]}>
        <Ellipsis size={14} color="#FFFFFF" strokeWidth={3} />
      </View>
      <View style={styles.copy}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.title, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
        >
          {subtitle}
        </Text>
      </View>
      <ChevronRight size={18} color={colors.onSurfaceVariant} />
    </Pressable>
  );
}

// The review queues that have work waiting, linked to the screens that act on them.
export function AttentionSection({ dashboard }: { dashboard: EdirDashboard }) {
  const { colors } = useTheme();
  const rows = [
    {
      key: "payments",
      count: dashboard.pendingPaymentReviews,
      title: tr(en.edir.dashboard.paymentsAwaitingReview),
      subtitle: namesSummary(
        dashboard.paymentReviewItems.map((item) => item.memberName),
        dashboard.pendingPaymentReviews,
      ),
      tone: "warning" as Tone,
      onPress: () =>
        router.navigate({
          pathname: "/edir/contribution",
          params: { tab: "contributions" },
        } as Href),
    },
    {
      key: "family",
      count: dashboard.pendingFamilyRequests,
      title: tr(en.edir.dashboard.familyRequestsAwaitingReview),
      subtitle: dashboard.familyRequestItems[0]
        ? `${typeLabel(dashboard.familyRequestItems[0].relationshipType)} · ${dashboard.familyRequestItems[0].memberName}`
        : "",
      tone: "primary" as Tone,
      onPress: () => router.push("/edir/members" as Href),
    },
    {
      key: "cases",
      count: dashboard.openBenefitCases,
      title: tr(en.edir.dashboard.openCases),
      subtitle: dashboard.benefitCaseItems[0]
        ? `${dashboard.benefitCaseItems[0].subjectName} · ${typeLabel(dashboard.benefitCaseItems[0].benefitType).toLowerCase()}`
        : "",
      tone: "danger" as Tone,
      onPress: () => router.navigate("/edir/events-support" as Href),
    },
  ].filter((row) => row.count > 0);

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.cardTitle, { color: colors.onSurface }]}
      >
        {tr(en.edir.dashboard.needsAttention)}
      </Text>
      {rows.length ? (
        rows.map((row, index) => (
          <AttentionRow
            key={row.key}
            title={row.title}
            subtitle={row.subtitle || tr(en.edir.dashboard.viewAll)}
            tone={row.tone}
            last={index === rows.length - 1}
            onPress={row.onPress}
          />
        ))
      ) : (
        <Text
          disableTranslation
          style={[styles.subtitle, { color: colors.onSurfaceVariant }]}
        >
          {tr(en.edir.dashboard.nothingNeedsAttention)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 2,
  },
  cardTitle: {
    fontSize: scale(14),
    fontFamily: "PlusJakartaSansBold",
    marginBottom: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, minWidth: 0, gap: 1 },
  title: { fontSize: scale(12.5), fontFamily: "PlusJakartaSansBold" },
  subtitle: { fontSize: scale(10.5) },
});
