import { Text } from "@/src/components/ui/text";
import type { LucideIcon } from "lucide-react-native";
import { IconTile, type Tone } from "@/src/components/ui/design-kit";
import { Pencil } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Button, useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";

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
        {icon ? <IconTile icon={icon} tone={iconTone} size={38} /> : null}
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
          <Button
            mode="contained-tonal"
            compact
            onPress={onAction}
            icon={({ size, color }) => <Pencil size={size} color={color} />}
          >
            {actionLabel}
          </Button>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function SettingsRow({
  label,
  value,
  muted = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderTopColor: colors.outlineVariant }]}>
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
    padding: 16,
    gap: 8,
  },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginBottom: 4,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
  },
  description: {
    fontSize: scale(11),
    lineHeight: scale(16),
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: {
    flex: 1,
    fontSize: scale(12),
  },
  value: {
    fontSize: scale(12),
    fontFamily: "PlusJakartaSansSemiBold",
    textAlign: "right",
  },
});
