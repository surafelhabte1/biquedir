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
import { segmentColor, type EligiblePosition } from "./types";
import { scale } from "react-native-size-matters";

export type HubState =
  | { kind: "spin"; label: string }
  | { kind: "spinning" }
  | { kind: "round"; round: number | null };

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
            fill={segmentColor(0, 1)}
            stroke="#ffffff"
            strokeWidth={winnerIndex === 0 ? 4 : 1}
          />
        ) : (
          entries.map((entry, i) => (
            <Path
              key={entry.cycleParticipationId}
              d={slicePath(i, count, radius)}
              fill={segmentColor(i, count)}
              stroke={winnerIndex === i ? "#ffffff" : "rgba(255,255,255,0.15)"}
              strokeWidth={winnerIndex === i ? 4 : 1}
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
                {String(entry.positionNumber)}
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
  const hubSize = Math.max(72, size * 0.22);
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
          r={size / 2 - 12}
          fill="none"
          stroke={colors.primary}
          strokeOpacity={0.12}
          strokeWidth={6}
        />
        <Polygon
          points={`${size / 2},${20 + pointer} ${size / 2 - pointer},8 ${size / 2 + pointer},8`}
          fill={entries.length === 0 ? "#9ca3af" : colors.primary}
          stroke="#ffffff"
          strokeWidth={2}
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
              borderColor: colors.primary,
              backgroundColor: colors.surface,
            },
          ]}
        >
          {hub.kind === "spin" ? (
            <Text
              disableTranslation
              style={[styles.hubAction, { color: colors.primary }]}
            >
              {hub.label}
            </Text>
          ) : hub.kind === "spinning" ? (
            <Text
              disableTranslation
              style={[styles.hubAction, { color: colors.primary }]}
            >
              ···
            </Text>
          ) : (
            <>
              <Text
                disableTranslation
                style={[styles.hubCaption, { color: colors.onSurfaceVariant }]}
              >
                {translateKey(en.equb.round)}
              </Text>
              <Text
                disableTranslation
                style={[
                  styles.hubRound,
                  {
                    color: hub.round ? colors.primary : colors.onSurfaceVariant,
                  },
                ]}
              >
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
    borderWidth: 2,
    borderStyle: "solid",
    elevation: 3,
  },
  hubAction: {
    fontSize: scale(18),
    fontFamily: "PlusJakartaSansBold",
    letterSpacing: 1,
  },
  hubCaption: {
    fontSize: scale(10),
    fontFamily: "PlusJakartaSansSemiBold",
  },
  hubRound: {
    fontSize: scale(24),
    fontFamily: "PlusJakartaSansBold",
  },
});
