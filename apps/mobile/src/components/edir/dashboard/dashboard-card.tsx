import en from "@/i18n/locales/en.json";
import i18n from "@/i18n";
import { translateKey } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { ArrowRight, ChevronDown } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

// Section card used across the dashboard: title, optional description,
// optional right-hand accessory and an optional "View all" style link.
// Pass `expanded` + `onToggle` to make the body collapsible from the header.
export function DashboardCard({
  title,
  description,
  accessory,
  linkLabel,
  onLinkPress,
  compact = false,
  expanded,
  onToggle,
  children,
}: {
  title: string;
  description?: string;
  accessory?: ReactNode;
  linkLabel?: string;
  onLinkPress?: () => void;
  compact?: boolean;
  expanded?: boolean;
  onToggle?: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const collapsible = Boolean(onToggle);
  const open = !collapsible || expanded !== false;
  const Head = collapsible ? TouchableOpacity : View;
  return (
    <View
      style={[
        styles.card,
        compact ? styles.compactCard : undefined,
        { backgroundColor: colors.surface, borderColor: colors.outline },
      ]}
    >
      <Head
        {...(collapsible
          ? {
              accessibilityRole: "button" as const,
              accessibilityState: { expanded: open },
              accessibilityLabel: `${open ? "Collapse" : "Expand"} ${title}`,
              onPress: onToggle,
            }
          : {})}
        style={[styles.head, compact ? styles.compactHead : undefined]}
      >
        <View style={styles.copy}>
          <Text
            disableTranslation
            style={[
              styles.title,
              compact ? styles.compactTitle : undefined,
              { color: colors.onSurface },
            ]}
          >
            {title}
          </Text>
          {description ? (
            <Text
              disableTranslation
              style={[
                styles.description,
                compact ? styles.compactDescription : undefined,
                { color: colors.onSurfaceVariant },
              ]}
            >
              {description}
            </Text>
          ) : null}
        </View>
        {accessory}
        {collapsible ? (
          <View style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}>
            <ChevronDown
              size={compact ? 17 : 20}
              color={colors.onSurfaceVariant}
            />
          </View>
        ) : null}
      </Head>
      {open ? children : null}
      {open && linkLabel && onLinkPress ? (
        <TouchableOpacity
          accessibilityRole="link"
          accessibilityLabel={i18n.t(translateKey(en.edir.valueValue2), {
            value0: linkLabel,
            value1: title,
          })}
          onPress={onLinkPress}
          style={[styles.link, compact ? styles.compactLink : undefined]}
        >
          <Text
            disableTranslation
            style={[
              styles.linkText,
              compact ? styles.compactLinkText : undefined,
              { color: colors.primary },
            ]}
          >
            {linkLabel}
          </Text>
          <ArrowRight size={compact ? 12 : 14} color={colors.primary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function DashboardEmpty({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Text
        disableTranslation
        style={[styles.emptyTitle, { color: colors.onSurface }]}
      >
        {title}
      </Text>
      <Text
        disableTranslation
        style={[styles.description, { color: colors.onSurfaceVariant }]}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  compactCard: { borderRadius: 12, padding: 12, gap: 8 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  compactHead: { gap: 8 },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: scale(14), fontFamily: "PlusJakartaSansBold" },
  compactTitle: { fontSize: scale(12.5) },
  description: { fontSize: scale(11), lineHeight: scale(16) },
  compactDescription: { fontSize: scale(10), lineHeight: scale(14) },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    alignSelf: "flex-start",
  },
  compactLink: { gap: 3 },
  linkText: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
  compactLinkText: { fontSize: scale(11) },
  empty: { paddingVertical: 8, gap: 2 },
  emptyTitle: { fontSize: scale(12), fontFamily: "PlusJakartaSansSemiBold" },
});
