import { appFonts } from "@/assets/fonts/fonts";
import { MD3LightTheme, type MD3Theme } from "react-native-paper";

export const lightTheme: MD3Theme = {
  ...MD3LightTheme,
  fonts: appFonts,

  colors: {
    ...MD3LightTheme.colors,

    primary: "#0DBF6E",
    onPrimary: "#FFFFFF",
    primaryContainer: "#E6F7EF",
    onPrimaryContainer: "#00875A",

    secondary: "#0A8A4F",
    onSecondary: "#FFFFFF",
    secondaryContainer: "#E6F7EF",
    onSecondaryContainer: "#0A8A4F",

    tertiary: "#26A69A",
    onTertiary: "#FFFFFF",
    tertiaryContainer: "#E0F2F1",
    onTertiaryContainer: "#004D40",

    error: "#E53935",
    onError: "#FFFFFF",
    errorContainer: "#FFEBEE",
    onErrorContainer: "#B71C1C",

    background: "#F4F7F5",
    onBackground: "#0D1F14",

    surface: "#FFFFFF",
    onSurface: "#0D1F14",
    surfaceVariant: "#EEF3F0",
    onSurfaceVariant: "#6B8070",

    outline: "#DDE8E2",
    outlineVariant: "#EEF3F0",

    shadow: "#000000",
    scrim: "#000000",

    inverseSurface: "#0D1F14",
    inverseOnSurface: "#F4F7F5",
    inversePrimary: "#80E6B6",

    elevation: {
      level0: "transparent",
      level1: "#F0F5F2",
      level2: "#EBF1EE",
      level3: "#E6EEE9",
      level4: "#E4ECE7",
      level5: "#E0E9E3",
    },
    surfaceDisabled: "rgba(13, 31, 20, 0.12)",
    onSurfaceDisabled: "rgba(13, 31, 20, 0.38)",
    backdrop: "rgba(13, 31, 20, 0.40)",
  },
};

// react-native-paper's MD3Colors is a `type`, not an `interface`, so it
// can't be extended via declaration merging - these live as a sibling
// export instead of inside lightTheme.colors. Used by StatusIndicator
// (src/components/common/status.tsx) instead of hardcoding hex there.
export const statusColors = {
  success: { bgColor: "#dcfce7", textColor: "#15803d" },
  active: { bgColor: "#a9fbc6", textColor: "#15803d" },
  danger: { bgColor: "#fee2e2", textColor: "#b91c1c" },
  warning: { bgColor: "#fef9c3", textColor: "#a16207" },
  neutral: { bgColor: "#e2e8f0", textColor: "#475569" },
  admin: { bgColor: "#EDE4FC", textColor: "#7C3AED" },
};
