import type { LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";

/** Height of the bottom tab bar, not counting the bottom safe-area inset. */
export const TAB_BAR_HEIGHT = 80;

const SIZE = 58;
// Space between the circle and the edge of the notch cut into the bar.
const NOTCH_GAP = 6;
const NOTCH_RADIUS = SIZE / 2 + NOTCH_GAP;
// Rounded corners where the bar's top edge turns down into the notch.
const SHOULDER_RADIUS = 10;
// How far the circle's centre sits below the bar's top edge.
const CENTER_DROP = 12;

/**
 * Empty slot for the tab whose icon is drawn by RaisedTabButton. Android clips
 * a tab icon to the bar, so the raised circle cannot live inside the bar itself.
 */
export function RaisedTabPlaceholder() {
  return <View style={{ width: 24, height: 24 }} />;
}

function notchedBarPaths(width: number, height: number, centerX: number) {
  const r = SHOULDER_RADIUS;
  const R = NOTCH_RADIUS;
  const c = CENTER_DROP;
  // The curve from the left shoulder, down around the circle, to the right one.
  const curve =
    `A${r} ${r} 0 0 1 ${centerX - R} ${r} ` +
    `V${c} ` +
    `A${R} ${R} 0 0 0 ${centerX + R} ${c} ` +
    `V${r} ` +
    `A${r} ${r} 0 0 1 ${centerX + R + r} 0`;
  const edge = `M0 0 H${centerX - R - r} ${curve} H${width}`;
  return { edge, fill: `${edge} V${height} H0 Z` };
}

/**
 * Bar background with a round notch cut out of its top edge for the raised
 * button. Fill the tab bar with it and make the bar itself transparent.
 */
export function NotchedTabBarBackground({
  centerPercent = 50,
}: {
  centerPercent?: number;
}) {
  const { colors } = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { edge, fill } = notchedBarPaths(
    size.width,
    size.height,
    (size.width * centerPercent) / 100,
  );
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ width, height });
      }}
    >
      {size.width > 0 ? (
        <Svg width={size.width} height={size.height}>
          {/* The notch shows the screen background, whatever lies behind. */}
          <Rect
            width={size.width}
            height={size.height}
            fill={colors.background}
          />
          <Path d={fill} fill={colors.surface} />
          <Path
            d={edge}
            fill="none"
            stroke={colors.outline}
            strokeWidth={StyleSheet.hairlineWidth}
          />
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * The raised circle drawn over the bar's notch for one standout tab. Render it
 * as a sibling after the tab bar, inside a container that fills the screen.
 */
export function RaisedTabButton({
  icon: Icon,
  label,
  focused,
  onPress,
  centerPercent,
}: {
  icon: LucideIcon;
  label: string;
  focused: boolean;
  onPress: () => void;
  centerPercent?: number;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.overlay,
        {
          bottom: insets.bottom + TAB_BAR_HEIGHT - CENTER_DROP - SIZE / 2,
        },
        centerPercent === undefined
          ? styles.centeredOverlay
          : {
              left: `${centerPercent}%`,
              width: SIZE,
              marginLeft: -SIZE / 2,
            },
      ]}
    >
      {/* Plain Pressable: a ripple would flash the square bounds on Android. */}
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: focused }}
        onPress={onPress}
        style={[
          styles.circle,
          {
            backgroundColor: colors.primary,
            transform: [{ scale: focused ? 1.05 : 1 }],
          },
        ]}
      >
        <Icon size={26} color={colors.onPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    alignItems: "center",
  },
  centeredOverlay: {
    left: 0,
    right: 0,
  },
  circle: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
