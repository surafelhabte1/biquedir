import en from "@/i18n/locales/en.json";
import { translateKey } from "@/i18n/translationUtil";
import { Index as TouchableOpacity } from "@/src/components/ui/touchable-opacity";
import { Text } from "@/src/components/ui/text";
import { memo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import Svg, {
  Circle,
  G,
  Path,
  Polygon,
  Text as SvgText,
} from "react-native-svg";
import { type EligiblePosition } from "./types";
import { scale } from "react-native-size-matters";

export type HubState =
  | { kind: "spin"; label: string; round: number | null }
  | { kind: "spinning" }
  | { kind: "round"; round: number | null };

// Alternating primary shades, so neighbouring slices always read apart.
const SEGMENT_SHADES = ["#087EA4", "#3FA6C8", "#06607E", "#7CC4DD"];
const HUB_NAVY = "#17324D";

function segmentShade(index: number, count: number) {
  // An odd count would put two equal shades side by side where the ring closes.
  if (count % 2 === 1 && index === count - 1) return SEGMENT_SHADES[1]!;
  return SEGMENT_SHADES[index % 2 === 0 ? 0 : 1]!;
}

function slicePath(index: number, count: number, radius: number) {
  const seg = (2 * Math.PI) / count;
  const start = index * seg - Math.PI / 2;
  const end = start + seg;
  const x1 = radius * Math.cos(start);
  const y1 = radius * Math.sin(start);
  const x2 = radius * Math.cos(end);
  const y2 = radius * Math.sin(end);
  const largeArc = seg > Math.PI ? 1 : 0;
  return `M0 0 L${x1} ${y1} A${radius} ${radius} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

// The pie only re-renders when its entries or the highlighted winner change,
// not on every animation frame - rotation runs natively on the wrapper.
const WheelFace = memo(function WheelFace({
  entries,
  winnerIndex,
  size,
}: {
  entries: EligiblePosition[];
  winnerIndex: number | null;
  size: number;
}) {
  const radius = size / 2 - 20;
  const count = entries.length;
  const seg = 360 / Math.max(count, 1);
  const showLabels = count > 0 && count <= 30;
  const fontSize = Math.max(
    10,
    Math.min(16, (size / Math.max(count, 1)) * 0.8),
  );

  return (
    <Svg width={size} height={size}>
      <G x={size / 2} y={size / 2}>
        {count === 0 ? (
          <Circle
            r={radius}
            fill="hsl(210, 10%, 88%)"
            stroke="rgba(255,255,255,0.65)"
            strokeWidth={1.5}
          />
        ) : count === 1 ? (
          <Circle
            r={radius}
            fill={SEGMENT_SHADES[0]}
            stroke="#ffffff"
            strokeWidth={winnerIndex === 0 ? 4 : 1}
          />
        ) : (
          entries.map((entry, i) => (
            <Path
              key={entry.cycleParticipationId}
              d={slicePath(i, count, radius)}
              fill={
                winnerIndex !== null && winnerIndex !== i
                  ? SEGMENT_SHADES[3]
                  : segmentShade(i, count)
              }
              stroke="#ffffff"
              strokeWidth={winnerIndex === i ? 4 : 1.5}
            />
          ))
        )}
        {entries.map((entry, i) => {
          const isWinner = winnerIndex === i;
          if (!showLabels && !isWinner) return null;
          const angle = i * seg + seg / 2;
          return (
            <G key={`label-${entry.cycleParticipationId}`} rotation={angle}>
              <SvgText
                y={-radius * 0.62}
                fill="#ffffff"
                fontSize={isWinner ? fontSize + 3 : fontSize}
                fontWeight={isWinner ? "700" : "600"}
                textAnchor="middle"
              >
                {`#${entry.positionNumber}`}
              </SvgText>
            </G>
          );
        })}
      </G>
    </Svg>
  );
});

export function SpinWheel({
  entries,
  winnerIndex,
  rotation,
  hub,
  onPressHub,
  size,
}: {
  entries: EligiblePosition[];
  winnerIndex: number | null;
  rotation: Animated.Value;
  hub: HubState;
  onPressHub?: () => void;
  size: number;
}) {
  const { colors } = useTheme();
  const hubSize = Math.max(84, size * 0.27);
  const pointer = size * 0.035;
  const spin = rotation.interpolate({
    inputRange: [0, 360],
    outputRange: ["0deg", "360deg"],
  });
  const canPress = hub.kind === "spin" && Boolean(onPressHub);

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ transform: [{ rotate: spin }] }}>
        <WheelFace entries={entries} winnerIndex={winnerIndex} size={size} />
      </Animated.View>

      {/* Rim and pointer stay still while the face turns. */}
      <Svg
        width={size}
        height={size}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={size / 2 - 17}
          fill="none"
          stroke={colors.primaryContainer}
          strokeWidth={6}
        />
        <Polygon
          points={`${size / 2},${24 + pointer} ${size / 2 - pointer},4 ${size / 2 + pointer},4`}
          fill={entries.length === 0 ? "#9ca3af" : HUB_NAVY}
          stroke="#ffffff"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
      </Svg>

      <View
        style={[StyleSheet.absoluteFill, styles.center]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={hub.kind === "spin" ? hub.label : "Draw wheel"}
          disabled={!canPress}
          onPress={onPressHub}
          style={[
            styles.hub,
            {
              width: hubSize,
              height: hubSize,
              borderRadius: hubSize / 2,
              borderColor: "#ffffff",
              backgroundColor: HUB_NAVY,
            },
          ]}
        >
          {hub.kind === "spin" ? (
            <>
              <Text disableTranslation style={styles.hubAction}>
                {translateKey(en.equb.draw.tap, "equb.draw.tap")}
              </Text>
              <Text disableTranslation style={styles.hubSub}>
                {translateKey(en.equb.draw.toDraw)}
              </Text>
            </>
          ) : hub.kind === "spinning" ? (
            <Text disableTranslation style={styles.hubAction}>
              ···
            </Text>
          ) : (
            <>
              <Text disableTranslation style={styles.hubCaption}>
                {translateKey(en.equb.round)}
              </Text>
              <Text disableTranslation style={styles.hubRound}>
                {hub.round ? String(hub.round) : "—"}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
    justifyContent: "center",
  },
  hub: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 4,
    borderStyle: "solid",
    elevation: 5,
  },
  hubAction: {
    color: "#ffffff",
    fontSize: scale(19),
    lineHeight: scale(24),
    fontFamily: "PlusJakartaSansBold",
  },
  hubCaption: {
    color: "rgba(255,255,255,0.72)",
    fontSize: scale(9),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  hubSub: {
    color: "rgba(255,255,255,0.72)",
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansMedium",
  },
  hubRound: {
    color: "#ffffff",
    fontSize: scale(24),
    fontFamily: "PlusJakartaSansBold",
  },
});
