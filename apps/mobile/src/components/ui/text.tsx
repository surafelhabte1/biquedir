import {
  isTranslationKeyValid,
  resolveTranslationKey,
  translateText as translateResolvedText,
} from "@/i18n/translationUtil";
import { createContext, ReactNode, useContext, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { StyleProp, StyleSheet, Text, TextStyle } from "react-native";
import { useTheme } from "react-native-paper";
// Custom fonts ship one file per weight; on Android a fontWeight applied to
// a single-weight family falls back to the system font, so map the weight
// to the matching Plus Jakarta Sans file instead.
function familyForWeight(weight: TextStyle["fontWeight"]) {
  const value = String(weight ?? "400");
  if (value === "bold" || Number(value) >= 600) return "PlusJakartaSansSemiBold";
  if (Number(value) >= 500) return "PlusJakartaSansMedium";
  return "PlusJakartaSans";
}

// True inside another <Text>: nested text inherits its parent's colour and
// size, so the defaults below are applied only to the outermost Text.
const NestedTextContext = createContext(false);

export type TextVariant =
  | "displayLarge"
  | "displayMedium"
  | "displaySmall"
  | "headlineLarge"
  | "headlineMedium"
  | "headlineSmall"
  | "titleLarge"
  | "titleMedium"
  | "titleSmall"
  | "labelLarge"
  | "labelMedium"
  | "labelSmall"
  | "bodyLarge"
  | "bodyMedium"
  | "bodySmall";

const CustomText = ({
  children,
  disableTranslation,
  onPress,
  style = {},
  className,
  variant,
  numberOfLines,
}: {
  children: ReactNode;
  disableTranslation?: boolean;
  onPress?: () => void;
  style?: StyleProp<TextStyle> | undefined;
  className?: string;
  variant?: TextVariant;
  numberOfLines?: number;
}) => {
  const { t } = useTranslation();

  const translateText = (value: string) => {
    const translated = translateResolvedText(value, t);
    if (translated !== value) return translated;

    const leading = value.match(/^\s*/)?.[0] ?? "";
    const trailing = value.match(/\s*$/)?.[0] ?? "";
    const content = value.slice(leading.length, value.length - trailing.length);
    if (!content) return value;

    return `${leading}${translateResolvedText(content, t)}${trailing}`;
  };

  const translateChildren = (node: ReactNode): ReactNode => {
    if (typeof node === "string") return translateText(node);
    if (Array.isArray(node)) return node.map(translateChildren);
    return node;
  };

  useEffect(() => {
    if (disableTranslation) {
      return;
    }
    if (!isTranslationKeyValid(children)) {
      // console.warn(`Translation key "${children}" not found in en.json`);
    }
  }, [disableTranslation, children]);

  const variantStyles: Record<TextVariant, TextStyle> = {
    displayLarge: { fontSize: 57, fontWeight: "400" },
    displayMedium: { fontSize: 45, fontWeight: "400" },
    displaySmall: { fontSize: 36, fontWeight: "400" },
    headlineLarge: { fontSize: 32, fontWeight: "400" },
    headlineMedium: { fontSize: 28, fontWeight: "400" },
    headlineSmall: { fontSize: 24, fontWeight: "400" },
    titleLarge: { fontSize: 22, fontWeight: "500" },
    titleMedium: { fontSize: 16, fontWeight: "500" },
    titleSmall: { fontSize: 14, fontWeight: "500" },
    labelLarge: { fontSize: 14, fontWeight: "500" },
    labelMedium: { fontSize: 12, fontWeight: "500" },
    labelSmall: { fontSize: 11, fontWeight: "500" },
    bodyLarge: { fontSize: 16, fontWeight: "400" },
    bodyMedium: { fontSize: 14, fontWeight: "400" },
    bodySmall: { fontSize: 12, fontWeight: "400" },
  };

  const { colors } = useTheme();
  const nested = useContext(NestedTextContext);
  const appliedVariant = variant ?? "titleMedium";
  // Without an explicit variant only the default size applies; the weight
  // comes from the style (regular otherwise) so body copy isn't medium weight.
  const base: TextStyle = variant
    ? variantStyles[variant]
    : { fontSize: variantStyles[appliedVariant].fontSize };
  const flattened = StyleSheet.flatten(nested && !variant ? [style] : [base, style]) ?? {};
  const classWeight = /\bfont-(bold|semibold)\b/.test(className ?? "")
    ? "600"
    : /\bfont-medium\b/.test(className ?? "")
      ? "500"
      : undefined;
  // Screens that set fontFamily / color keep them; everything else gets the
  // app font for its weight and the theme text colour (readable in dark mode).
  const resolved: TextStyle =
    flattened.fontFamily ||
    (nested && flattened.fontWeight === undefined && !classWeight)
      ? flattened
      : {
          ...flattened,
          fontFamily: familyForWeight(classWeight ?? flattened.fontWeight),
          fontWeight: undefined,
        };

  return (
    <Text
      style={nested ? resolved : [{ color: colors.onSurface }, resolved]}
      className={className ?? ""}
      onPress={onPress}
      numberOfLines={numberOfLines}
    >
      <NestedTextContext.Provider value>
        {translateChildren(children)}
      </NestedTextContext.Provider>
    </Text>
  );
};
export { CustomText as Text };
