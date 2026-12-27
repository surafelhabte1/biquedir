// Shared visual building blocks for the polished workspace screens.
// They are presentation only: every colour comes from the active Paper
// theme, so light and dark themes keep working without extra code.
import { useTranslation } from "react-i18next";
import { translateText as translateResolvedText } from "@/i18n/translationUtil";
import { Text } from "@/src/components/ui/text";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import type { LucideIcon } from "lucide-react-native";
import {
  AlertTriangle,
  ChevronRight,
  Info,
  Search,
  X,
} from "lucide-react-native";
import type { ReactNode } from "react";
import {
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme, type MD3Theme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export type Tone = "primary" | "success" | "warning" | "danger" | "neutral";

export function toneColors(theme: MD3Theme, tone: Tone) {
  const { colors, dark } = theme;
  switch (tone) {
    case "success":
      return dark
        ? { bg: "#123524", fg: "#4ADE80" }
        : { bg: "#DCFCE7", fg: "#15803D" };
    case "warning":
      return dark
        ? { bg: "#3B2F0A", fg: "#FACC15" }
        : { bg: "#FEF3C7", fg: "#B45309" };
    case "danger":
      return { bg: colors.errorContainer, fg: colors.error };
    case "neutral":
      return { bg: colors.surfaceVariant, fg: colors.onSurfaceVariant };
    default:
      return { bg: colors.primaryContainer, fg: colors.primary };
  }
}

/** The success green used for fills (like ProgressBar): dark green. */
const SUCCESS_STRONG = "#16A34A";

/**
 * Colors for filled elements (pills, icon tiles, banners). Success fills
 * with dark green and white content; the other tones keep their tint.
 */
export function filledToneColors(theme: MD3Theme, tone: Tone) {
  if (tone === "success") return { bg: SUCCESS_STRONG, fg: "#FFFFFF" };
  return toneColors(theme, tone);
}

const statusToneMap: Record<string, Tone> = {
  PAID: "success",
  APPROVED: "success",
  SETTLED: "success",
  COMPLETED: "success",
  FULFILLED: "success",
  ACTIVE: "success",
  COVERED: "success",
  WAIVED: "neutral",
  UNPAID: "danger",
  MISSED: "danger",
  OVERDUE: "danger",
  REJECTED: "danger",
  CANCELLED: "danger",
  FAILED: "danger",
  PENDING: "warning",
  IN_REVIEW: "warning",
  SUBMITTED: "warning",
  PARTIAL: "warning",
  PARTIALLY_PAID: "warning",
  AWAITING_SIGNATURE: "warning",
};

/** Maps an API status (any case, spaces or underscores) to a pill tone. */
export function statusTone(status?: string | null): Tone {
  const key = String(status ?? "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
  return statusToneMap[key] ?? "neutral";
}

export function useToneColors(tone: Tone) {
  return toneColors(useTheme(), tone);
}

/** Primary-coloured band that continues the app bar; cards can overlap it with `HeroOverlap`. */
export function HeroBand({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[kit.hero, { backgroundColor: colors.primary }, style]}>
      {children}
    </View>
  );
}

/** Wraps content that should lift up over the bottom of a `HeroBand`. */
export function HeroOverlap({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[kit.overlap, style]}>{children}</View>;
}

export function Card({
  children,
  style,
  flush = false,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** No inner horizontal padding top/bottom, for row lists. */
  flush?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const cardStyle = [
    kit.card,
    flush ? kit.cardFlush : undefined,
    { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
    style,
  ];
  if (onPress) {
    return (
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={cardStyle}
      >
        {children}
      </TouchableOpacity>
    );
  }
  return <View style={cardStyle}>{children}</View>;
}

export function SectionHeader({
  title,
  meta,
  actionLabel,
  onAction,
  style,
}: {
  title: string;
  meta?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[kit.sectionHeader, style]}>
      <Text
        disableTranslation
        numberOfLines={1}
        style={[kit.sectionTitle, { color: colors.onSurface }]}
      >
        {title}
      </Text>
      {actionLabel && onAction ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={translateResolvedText(actionLabel, t)}
          hitSlop={8}
          onPress={onAction}
          style={kit.sectionAction}
        >
          <Text
            disableTranslation
            style={[kit.sectionActionText, { color: colors.primary }]}
          >
            {actionLabel}
          </Text>
          <ChevronRight size={14} color={colors.primary} />
        </TouchableOpacity>
      ) : meta ? (
        <Text
          disableTranslation
          style={[kit.meta, { color: colors.onSurfaceVariant }]}
        >
          {meta}
        </Text>
      ) : null}
    </View>
  );
}

export function IconTile({
  icon: Icon,
  tone = "primary",
  size = 40,
  onHero = false,
}: {
  icon: LucideIcon;
  tone?: Tone;
  size?: number;
  onHero?: boolean;
}) {
  const theme = useTheme();
  const { bg, fg } = onHero
    ? { bg: "rgba(255,255,255,0.16)", fg: theme.colors.onPrimary }
    : filledToneColors(theme, tone);
  return (
    <View
      style={[
        kit.iconTile,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          backgroundColor: bg,
        },
      ]}
    >
      <Icon size={Math.round(size * 0.5)} color={fg} strokeWidth={2} />
    </View>
  );
}

export function Pill({
  label,
  tone = "primary",
  onHero = false,
  solid = false,
}: {
  label: string;
  tone?: Tone;
  onHero?: boolean;
  /** Fill with the tone's strong color (like ProgressBar) and white text. */
  solid?: boolean;
}) {
  const theme = useTheme();
  const { bg, fg } = onHero
    ? { bg: "rgba(255,255,255,0.18)", fg: theme.colors.onPrimary }
    : solid
      ? { bg: toneColors(theme, tone).fg, fg: "#FFFFFF" }
      : filledToneColors(theme, tone);
  return (
    <View style={[kit.pill, { backgroundColor: bg }]}>
      <Text disableTranslation style={[kit.pillText, { color: fg }]}>
        {label}
      </Text>
    </View>
  );
}

export function ProgressBar({
  percent,
  onHero = false,
  tone = "primary",
}: {
  percent: number;
  onHero?: boolean;
  tone?: Tone;
}) {
  const theme = useTheme();
  const width = `${Math.min(100, Math.max(0, percent))}%` as const;
  return (
    <View
      style={[
        kit.track,
        {
          backgroundColor: onHero
            ? "rgba(255,255,255,0.22)"
            : theme.colors.outlineVariant,
        },
      ]}
    >
      <View
        style={[
          kit.fill,
          {
            width,
            backgroundColor: onHero
              ? theme.colors.inversePrimary
              : toneColors(theme, tone).fg,
          },
        ]}
      />
    </View>
  );
}

export function StatTile({
  icon,
  tone = "primary",
  label,
  value,
  hint,
  hintTone,
  layout = "grid",
}: {
  icon: LucideIcon;
  tone?: Tone;
  label: string;
  value: string;
  hint?: string;
  /** Colours the hint, e.g. "danger" for overdue counts. */
  hintTone?: Tone;
  layout?: "grid" | "list";
}) {
  const theme = useTheme();
  const { colors } = theme;
  const hintColor = hintTone
    ? toneColors(theme, hintTone).fg
    : colors.onSurfaceVariant;
  const isList = layout === "list";
  const labelText = (
    <Text
      disableTranslation
      numberOfLines={isList ? 2 : 1}
      style={[kit.statLabel, { color: colors.onSurfaceVariant }]}
    >
      {label}
    </Text>
  );
  const valueText = (
    <Text
      disableTranslation
      numberOfLines={1}
      style={[kit.statValue, { color: colors.onSurface }]}
    >
      {value}
    </Text>
  );
  const hintText = hint ? (
    <Text
      disableTranslation
      numberOfLines={isList ? 2 : 1}
      style={[
        kit.statHint,
        { color: hintColor },
        hintTone ? kit.statHintStrong : undefined,
      ]}
    >
      {hint}
    </Text>
  ) : null;
  return (
    <View
      style={[
        kit.stat,
        isList ? kit.statList : kit.statGrid,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      {isList ? (
        <>
          <IconTile icon={icon} tone={tone} size={32} />
          <View style={kit.statListText}>
            {valueText}
            {labelText}
            {hintText}
          </View>
        </>
      ) : (
        <>
          <View style={kit.statHead}>
            <IconTile icon={icon} tone={tone} size={28} />
            <View style={kit.statListText}>
              {valueText}
              {labelText}
              {hintText}
            </View>
          </View>
        </>
      )}
    </View>
  );
}

/** A tappable list row inside a flush `Card`. */
export function ListRow({
  leading,
  title,
  subtitle,
  trailing,
  onPress,
  highlighted = false,
  last = false,
  dense = false,
  accessibilityLabel,
}: {
  leading?: ReactNode;
  /** Shorter rows for compact cards. */
  dense?: boolean;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  highlighted?: boolean;
  last?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const a11yLabel = translateResolvedText(accessibilityLabel ?? title, t);
  const content = (
    <>
      {leading}
      <View style={kit.rowText}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[kit.rowTitle, { color: colors.onSurface }]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            disableTranslation
            numberOfLines={2}
            style={[kit.rowSubtitle, { color: colors.onSurfaceVariant }]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing ??
        (onPress ? (
          <ChevronRight size={18} color={colors.onSurfaceVariant} />
        ) : null)}
    </>
  );
  const rowStyle = [
    kit.row,
    dense ? kit.rowDense : undefined,
    {
      borderBottomColor: colors.outlineVariant,
      borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
    },
    highlighted
      ? [kit.rowHighlighted, { backgroundColor: colors.secondaryContainer }]
      : undefined,
  ];
  return onPress ? (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      onPress={onPress}
      style={rowStyle}
    >
      {content}
    </TouchableOpacity>
  ) : (
    <View style={rowStyle}>{content}</View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
  style,
  icon: Icon = Search,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  style?: StyleProp<ViewStyle>;
  /** Leading icon; defaults to the search glass. */
  icon?: typeof Search;
}) {
  const { colors } = useTheme();
  // Placeholders bypass <Text>, so resolve translation keys here.
  const { t } = useTranslation();
  const label = translateResolvedText(placeholder, t);
  return (
    <View
      style={[
        kit.search,
        { backgroundColor: colors.surface, borderColor: colors.outline },
        style,
      ]}
    >
      <Icon size={18} color={colors.onSurfaceVariant} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor={colors.onSurfaceVariant}
        accessibilityLabel={label}
        returnKeyType="search"
        style={[kit.searchInput, { color: colors.onSurface }]}
      />
      {value ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={8}
          onPress={() => onChangeText("")}
        >
          <X size={16} color={colors.onSurfaceVariant} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={kit.chips}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <TouchableOpacity
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[
              kit.chip,
              selected
                ? {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  }
                : {
                    backgroundColor: colors.surface,
                    borderColor: colors.outline,
                  },
            ]}
          >
            <Text
              disableTranslation
              style={[
                kit.chipText,
                { color: selected ? colors.onPrimary : colors.onSurface },
              ]}
            >
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

/** Inline notice: info (primary), warning or danger. */
export function Banner({
  message,
  tone = "primary",
  compact,
  style,
}: {
  message: string;
  tone?: Tone;
  /** Tighter padding and smaller text, for dense sections. */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const { bg, fg } = filledToneColors(theme, tone);
  const Icon = tone === "warning" || tone === "danger" ? AlertTriangle : Info;
  return (
    <View
      accessibilityRole="alert"
      style={[
        kit.banner,
        compact && kit.bannerCompact,
        { backgroundColor: bg },
        style,
      ]}
    >
      <Icon size={compact ? 13 : 16} color={fg} />
      <Text
        disableTranslation
        style={[
          kit.bannerText,
          compact && kit.bannerTextCompact,
          { color: fg },
        ]}
      >
        {message}
      </Text>
    </View>
  );
}

/** Blue summary card at the top of a form: what the entry is for. */
export function FormSummaryCard({
  icon,
  label,
  title,
  amount,
}: {
  icon: LucideIcon;
  label?: string;
  title?: string;
  amount?: string;
}) {
  const { colors } = useTheme();
  const muted = { color: colors.onPrimary, opacity: 0.82 };
  return (
    <View style={[kit.summaryCard, { backgroundColor: colors.primary }]}>
      <IconTile icon={icon} onHero size={42} />
      <View style={kit.summaryText}>
        {label ? (
          <Text disableTranslation style={[kit.summaryLabel, muted]}>
            {label}
          </Text>
        ) : null}
        {title ? (
          <Text
            disableTranslation
            numberOfLines={2}
            style={[kit.summaryTitle, { color: colors.onPrimary }]}
          >
            {title}
          </Text>
        ) : null}
        {amount ? (
          <Text
            disableTranslation
            style={[kit.summaryAmount, { color: colors.onPrimary }]}
          >
            {amount}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export const kit = StyleSheet.create({
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    padding: 14,
  },
  summaryText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  summaryLabel: {
    fontSize: scale(10.5),
    lineHeight: scale(14),
  },
  summaryTitle: {
    fontSize: scale(13),
    fontFamily: "PlusJakartaSansBold",
  },
  summaryAmount: {
    fontSize: scale(17),
    fontFamily: "PlusJakartaSansBold",
  },
  search: {
    flex: 1,
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    fontSize: scale(12),
    fontFamily: "PlusJakartaSans",
  },
  chips: {
    gap: 8,
  },
  chip: {
    minHeight: 34,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
  },
  chipText: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  bannerCompact: {
    gap: 6,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  bannerTextCompact: {
    fontSize: scale(9.5),
    lineHeight: scale(13),
  },
  bannerText: {
    flex: 1,
    fontSize: scale(11),
    lineHeight: scale(16),
    fontFamily: "PlusJakartaSansMedium",
  },
  hero: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 58,
  },
  overlap: {
    marginTop: -46,
  },
  heroLabel: {
    fontSize: scale(10.5),
    fontFamily: "PlusJakartaSansSemiBold",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  heroTitle: {
    fontSize: scale(22),
    lineHeight: scale(28),
    letterSpacing: -0.4,
    fontFamily: "PlusJakartaSansBold",
  },
  heroBody: {
    fontSize: scale(11.5),
    lineHeight: scale(17),
  },
  card: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    gap: 12,
    shadowColor: "#17324D",
    shadowOpacity: 0.05,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  cardFlush: {
    paddingVertical: 0,
    paddingTop: 14,
    gap: 0,
    overflow: "hidden",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  sectionTitle: {
    flexShrink: 1,
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
  },
  sectionAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  sectionActionText: {
    fontSize: scale(11),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  meta: {
    fontSize: scale(10.5),
  },
  iconTile: {
    alignItems: "center",
    justifyContent: "center",
  },
  pill: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pillText: {
    fontSize: scale(9.5),
    fontFamily: "PlusJakartaSansBold",
  },
  track: {
    height: 7,
    borderRadius: 4,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 4,
  },
  stat: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 10,
    gap: 4,
  },
  statHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statGrid: {
    flex: 1,
  },
  statList: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  statListText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  statLabel: {
    fontSize: scale(10),
    lineHeight: scale(13),
  },
  statValue: {
    fontSize: scale(14),
    lineHeight: scale(19),
    fontFamily: "PlusJakartaSansBold",
  },
  statHint: {
    fontSize: scale(9.5),
    lineHeight: scale(12),
  },
  statHintStrong: {
    fontFamily: "PlusJakartaSansSemiBold",
  },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
  },
  rowDense: {
    minHeight: 42,
    paddingVertical: 7,
  },
  rowHighlighted: {
    marginHorizontal: -16,
    paddingHorizontal: 16,
  },
  rowText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  rowSubtitle: {
    fontSize: scale(10.5),
    lineHeight: scale(14),
  },
});
