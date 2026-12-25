import { Text } from "@/src/components/ui/text";
import i18n from "@/i18n";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useTheme } from "react-native-paper";
import { scale } from "react-native-size-matters";
import { toneColors, type Tone } from "@/src/components/ui/design-kit";

/** White rounded card with an optional title row. */
export function SubCard({
  title,
  right,
  children,
  style,
  highlighted = false,
}: {
  title?: string;
  right?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  highlighted?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        subUi.card,
        {
          backgroundColor: colors.surface,
          borderColor: highlighted ? colors.primary : colors.outlineVariant,
          borderWidth: highlighted ? 1.5 : 1,
        },
        style,
      ]}
    >
      {title || right ? (
        <View style={subUi.cardHead}>
          {title ? (
            <Text
              disableTranslation
              style={[subUi.cardTitle, { color: colors.onSurface }]}
            >
              {i18n.t(title)}
            </Text>
          ) : (
            <View />
          )}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Label on the left, value on the right, dashed line above all but the first. */
export function SubRow({
  label,
  value,
  first = false,
}: {
  label: string;
  value: string;
  first?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        subUi.row,
        !first && {
          borderTopWidth: 1,
          borderStyle: "dashed",
          borderTopColor: colors.outlineVariant,
        },
      ]}
    >
      <Text
        disableTranslation
        numberOfLines={2}
        style={[subUi.rowLabel, { color: colors.onSurfaceVariant }]}
      >
        {i18n.t(label)}
      </Text>
      <Text
        disableTranslation
        style={[subUi.rowValue, { color: colors.onSurface }]}
      >
        {i18n.t(value)}
      </Text>
    </View>
  );
}

/** "Label ......... used / limit" with a bar; turns amber near the limit. */
export function SubMeter({
  label,
  used,
  limit,
  unlimitedLabel,
}: {
  label: string;
  used: number;
  limit: number | null;
  unlimitedLabel: string;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const ratio = limit === null || limit <= 0 ? 0 : Math.min(1, used / limit);
  const tone: Tone =
    ratio >= 1 ? "danger" : ratio >= 0.9 ? "warning" : "primary";
  const fill = tone === "primary" ? colors.primary : toneColors(theme, tone).fg;
  return (
    <View style={subUi.meter}>
      <View style={subUi.meterLine}>
        <Text
          disableTranslation
          numberOfLines={1}
          style={[subUi.rowLabel, { color: colors.onSurfaceVariant }]}
        >
          {i18n.t(label)}
        </Text>
        <Text
          disableTranslation
          style={[subUi.rowValue, { color: colors.onSurface }]}
        >
          {used.toLocaleString()} /{" "}
          {limit === null ? i18n.t(unlimitedLabel) : limit.toLocaleString()}
        </Text>
      </View>
      {limit !== null ? (
        <View style={[subUi.track, { backgroundColor: colors.outlineVariant }]}>
          <View
            style={[
              subUi.fill,
              { backgroundColor: fill, width: `${ratio * 100}%` },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

export const subUi = StyleSheet.create({
  card: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 2,
  },
  cardTitle: {
    flexShrink: 1,
    fontSize: scale(13.5),
    fontFamily: "PlusJakartaSansBold",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 8,
  },
  rowLabel: { flexShrink: 1, fontSize: scale(11) },
  rowValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: scale(11.5),
    fontFamily: "PlusJakartaSansBold",
  },
  meter: { gap: 6, paddingVertical: 4 },
  meterLine: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  track: { height: 7, borderRadius: 99, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 99 },
});
