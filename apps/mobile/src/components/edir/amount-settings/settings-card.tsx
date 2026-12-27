import { Text } from "@/src/components/ui/text";
import type { LucideIcon } from "lucide-react-native";
import { IconTile, type Tone } from "@/src/components/ui/design-kit";
import { Pencil } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

/** "300 ETB" (the cards' display format; formatEtb is "ETB 300.00"). */
export function displayEtb(value?: string | null) {
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return value;
  return `${parsed.toLocaleString(undefined, { maximumFractionDigits: 2 })} ETB`;
}

export function EditPill({
  label,
  onPress,
  inverted = false,
}: {
  label: string;
  onPress: () => void;
  /** White pill for use on the primary hero card. */
  inverted?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={[
        styles.edit,
        inverted
          ? { backgroundColor: colors.surface, borderColor: colors.surface }
          : { borderColor: colors.outlineVariant },
      ]}
    >
      <Pencil size={14} color={inverted ? colors.primary : colors.onSurface} />
      <Text
        disableTranslation
        style={[
          styles.editText,
          { color: inverted ? colors.primary : colors.onSurface },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function SettingsCard({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  iconTone = "primary",
  children,
}: {
  title: string;
  description?: string;
  /** Optional tinted icon before the title. */
  icon?: LucideIcon;
  iconTone?: Tone;
  actionLabel?: string;
  onAction?: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant },
      ]}
    >
      <View style={styles.head}>
        {icon ? <IconTile icon={icon} tone={iconTone} size={34} /> : null}
        <View style={styles.copy}>
          <Text
            disableTranslation
            style={[styles.title, { color: colors.onSurface }]}
          >
            {title}
          </Text>
          {description ? (
            <Text
              disableTranslation
              style={[styles.description, { color: colors.onSurfaceVariant }]}
            >
              {description}
            </Text>
          ) : null}
        </View>
        {onAction && actionLabel ? (
          <EditPill label={actionLabel} onPress={onAction} />
        ) : null}
      </View>
      <View>{children}</View>
    </View>
  );
}

export function SettingsRow({
  label,
  value,
  muted = false,
  first = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
  /** The first row has no divider above it. */
  first?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.row,
        !first && {
          borderTopWidth: 1,
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <Text
        disableTranslation
        style={[styles.label, { color: colors.onSurfaceVariant }]}
      >
        {label}
      </Text>
      <Text
        disableTranslation
        style={[
          styles.value,
          { color: muted ? colors.onSurfaceVariant : colors.onSurface },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 6,
    gap: 6,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  copy: { flex: 1, gap: 2 },
  title: { fontSize: scale(13.5), fontFamily: "PlusJakartaSansBold" },
  description: { fontSize: scale(11), lineHeight: scale(16) },
  edit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  editText: { fontSize: scale(11.5), fontFamily: "PlusJakartaSansSemiBold" },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
    borderStyle: "dashed",
  },
  label: { flex: 1, fontSize: scale(12) },
  value: {
    fontSize: scale(12.5),
    fontFamily: "PlusJakartaSansBold",
    textAlign: "right",
  },
});
