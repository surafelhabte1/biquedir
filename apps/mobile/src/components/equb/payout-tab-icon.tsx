import Svg, { Circle, G, Path, Text as SvgText } from "react-native-svg";

/** EQUB payout tab icon: a handshake under a birr coin. */
export function PayoutTabIcon({
  color,
  size = 28,
}: {
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="1 1 62 62">
      <G
        fill="none"
        stroke={color}
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Coin */}
        <Circle cx={32} cy={15} r={11} />
        {/* Cuffs */}
        <Path d="M3 37L12 23L20 28L11 43Z" />
        <Path d="M61 37L52 23L44 28L53 43Z" />
        {/* Handshake */}
        <Path d="M19 29L25 28L31 31" />
        <Path d="M45 29L38 27 Q35 26 32 29L25 36 Q22 39 25 42 Q28 44 31 41L36 36L49 46 Q52 49 49 52 Q47 54 44 52L35 45" />
        <Path d="M12 40L25 54 Q28 57 31 54 M30 49L36 55 Q39 58 42 54L43 51" />
        <Path d="M51 40L47 44" />
      </G>
      <SvgText
        x={32}
        y={19}
        fontSize={10}
        fontWeight="bold"
        textAnchor="middle"
        fill={color}
      >
        ብር
      </SvgText>
    </Svg>
  );
}
