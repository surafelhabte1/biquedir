import Svg, { G, Path, Text as SvgText } from "react-native-svg";

/** EQUB collection tab icon: a hand dropping a birr coin. */
export function CollectionTabIcon({
  color,
  size = 28,
  bold = false,
}: {
  color: string;
  size?: number;
  /** Thicker lines, for the selected tab. */
  bold?: boolean;
}) {
  return (
    <Svg width={size} height={size} viewBox="11 3 53 53">
      <G
        fill="none"
        stroke={color}
        strokeWidth={bold ? 3.6 : 3}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* Cuff */}
        <Path d="M46.5 10L55.5 6.75L60.75 20.25L51.25 23.75Z" />
        {/* Back of the hand down to the fingertip */}
        <Path d="M46.5 11.5C42 13.5 37 13 31 12.5Q25 12 21.5 19L18.5 28.5" />
        {/* Palm and the curled thumb holding the coin */}
        <Path d="M51 23.5Q45.5 27 39 28.5Q33.5 30 30 31.8Q26 33.5 25.6 30.4Q25.5 28 28 26L35 21.5Q37.5 19.8 35.5 19.4Q31 19.4 27 22.5Q24 25 23.5 28" />
        {/* Coin, open where the finger crosses it */}
        <Path d="M21.07 29.9A10.75 10.75 0 1 0 32.98 33.09" />
      </G>
      <SvgText
        x={24.75}
        y={43.6}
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
