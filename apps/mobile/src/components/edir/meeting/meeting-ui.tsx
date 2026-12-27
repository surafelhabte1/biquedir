import i18n from "@/i18n";
import { Text } from "@/src/components/ui/text";
import type { Tone } from "@/src/components/ui/design-kit";
import {
  Coins,
  FileText,
  Gavel,
  Search,
  Stamp,
  Users,
  X,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  TextInput as RNTextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

export function meetingStatusTone(status: string): Tone {
  if (status === "SCHEDULED") return "primary";
  if (status === "HELD") return "success";
  if (status === "CANCELLED") return "danger";
  return "neutral";
}

function dateLocale() {
  return i18n.language === "am" ? "am-ET-u-ca-gregory" : "en-US";
}

/** "Sun 9:00" */
export function shortWeekdayTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = date.toLocaleDateString(dateLocale(), { weekday: "short" });
  const time = `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
  return `${day} ${time}`;
}

/** "Sun, Jan 4 · 9:00" */
export function longDateTime(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = date.toLocaleDateString(dateLocale(), {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const time = `${date.getHours()}:${String(date.getMinutes()).padStart(2, "0")}`;
  return `${day} · ${time}`;
}

/** "Jan 1, 2027" from an ISO date or date-time. */
export function mediumDate(value: string | null) {
  if (!value) return "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(dateLocale(), {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** "Jan 4" */
export function monthDay(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(dateLocale(), {
    month: "short",
    day: "numeric",
  });
}

export function plainText(html: string) {
  return html
    .replace(/<\/(p|div|li|h[1-6])>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Calendar badge: month above a big day number. */
export function DateBadge({
  value,
  variant,
}: {
  value: string | null;
  variant: "solid" | "soft" | "muted";
}) {
  const { colors, dark } = useTheme();
  const date = value ? new Date(value) : null;
  const valid = date && !Number.isNaN(date.getTime());
  const month = valid
    ? date.toLocaleDateString(dateLocale(), { month: "short" }).toUpperCase()
    : "—";
  const day = valid ? String(date.getDate()).padStart(2, "0") : "";
  const palette =
    variant === "solid"
      ? { bg: colors.primary, fg: colors.onPrimary }
      : variant === "soft"
        ? { bg: dark ? colors.primaryContainer : "#E0F2FE", fg: colors.primary }
        : { bg: colors.surfaceVariant, fg: colors.onSurfaceVariant };
  return (
    <View style={[ui.badge, { backgroundColor: palette.bg }]}>
      <Text disableTranslation style={[ui.badgeMonth, { color: palette.fg }]}>
        {month}
      </Text>
      <Text disableTranslation style={[ui.badgeDay, { color: palette.fg }]}>
        {day}
      </Text>
    </View>
  );
}

export function SectionLabel({ title }: { title: string }) {
  const { colors } = useTheme();
  return (
    <Text
      disableTranslation
      style={[ui.sectionLabel, { color: colors.onSurfaceVariant }]}
    >
      {title}
    </Text>
  );
}

export function SearchBox({
  value,
  onChangeText,
  placeholder,
  style,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        ui.search,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
        style,
      ]}
    >
      <Search size={18} color={colors.onSurfaceVariant} />
      <RNTextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.onSurfaceVariant}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        style={[ui.searchInput, { color: colors.onSurface }]}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => onChangeText("")}
        >
          <X size={16} color={colors.onSurfaceVariant} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Pill segmented control (two or more equal-width items). */
export function SegmentTabs<T extends string>({
  value,
  onChange,
  options,
  style,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, dark } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[
        ui.segment,
        { backgroundColor: dark ? colors.surfaceVariant : "#E3ECF2" },
        style,
      ]}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[
              ui.segmentItem,
              selected && [
                ui.segmentSelected,
                { backgroundColor: colors.surface },
              ],
            ]}
          >
            <Text
              disableTranslation
              style={[
                ui.segmentText,
                {
                  color: selected ? colors.primary : colors.onSurfaceVariant,
                  fontFamily: selected
                    ? "PlusJakartaSansBold"
                    : "PlusJakartaSansSemiBold",
                },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Fab({
  icon: Icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[ui.fab, { backgroundColor: colors.primary }]}
    >
      <Icon size={20} color={colors.onPrimary} />
      <Text
        disableTranslation
        style={[ui.fabText, { color: colors.onPrimary }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** White rounded card with an outline. */
export function Panel({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        ui.panel,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export const ui = StyleSheet.create({
  badge: {
    width: 44,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeMonth: {
    fontSize: scale(9.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.4,
  },
  badgeDay: {
    fontSize: scale(17),
    lineHeight: scale(21),
    fontFamily: "PlusJakartaSansBold",
  },
  sectionLabel: {
    marginTop: 6,
    marginLeft: 2,
    fontSize: scale(9.5),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  search: {
    minHeight: 42,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 0, fontSize: scale(12) },
  segment: { flexDirection: "row", padding: 4, borderRadius: 13 },
  segmentItem: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentSelected: {
    shadowColor: "#000",
    shadowOpacity: 0.08,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  segmentText: { fontSize: scale(11.5) },
  fab: {
    position: "absolute",
    right: 16,
    bottom: 20,
    minHeight: 44,
    borderRadius: 16,
    paddingHorizontal: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  fabText: { fontSize: scale(12), fontFamily: "PlusJakartaSansBold" },
  panel: { borderWidth: 1, borderRadius: 16, padding: 11 },
});

export function decisionVisual(type: string): { icon: LucideIcon; tone: Tone } {
  switch (type) {
    case "FINANCIAL":
      return { icon: Coins, tone: "success" };
    case "MEMBERSHIP":
      return { icon: Users, tone: "primary" };
    case "RESOLUTION":
      return { icon: Gavel, tone: "warning" };
    case "POLICY":
      return { icon: FileText, tone: "primary" };
    case "GENERAL":
      return { icon: Stamp, tone: "success" };
    default:
      return { icon: FileText, tone: "neutral" };
  }
}
