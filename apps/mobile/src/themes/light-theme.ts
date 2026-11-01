import { appFonts } from "@/assets/fonts/fonts";
import { MD3LightTheme, type MD3Theme } from "react-native-paper";

export const lightTheme: MD3Theme = {
  ...MD3LightTheme,
  fonts: appFonts,

  colors: {
    ...MD3LightTheme.colors,

    primary: "#087EA4",
    onPrimary: "#FFFFFF",
    primaryContainer: "#E0F2FE",
    onPrimaryContainer: "#075985",

    secondary: "#066580",
    onSecondary: "#FFFFFF",
    secondaryContainer: "#F0F7FB",
    onSecondaryContainer: "#17324D",

    tertiary: "#0EA5E9",
    onTertiary: "#FFFFFF",
    tertiaryContainer: "#E0F2FE",
    onTertiaryContainer: "#075985",

    error: "#A32C2C",
    onError: "#FFFFFF",
    errorContainer: "#FFF1EF",
    onErrorContainer: "#A32C2C",

    background: "#F4F9FC",
    onBackground: "#17324D",

    surface: "#FFFFFF",
    onSurface: "#17324D",
    surfaceVariant: "#F0F7FB",
    onSurfaceVariant: "#526779",

    outline: "#D8E6F0",
    outlineVariant: "#F0F7FB",

    shadow: "#000000",
    scrim: "#000000",

    inverseSurface: "#17324D",
    inverseOnSurface: "#F4F9FC",
    inversePrimary: "#7DD3FC",

    elevation: {
      level0: "transparent",
      level1: "#F4F9FC",
      level2: "#F0F7FB",
      level3: "#EAF3F8",
      level4: "#E4EFF6",
      level5: "#DDEAF3",
    },
    surfaceDisabled: "rgba(23, 50, 77, 0.12)",
    onSurfaceDisabled: "rgba(23, 50, 77, 0.38)",
    backdrop: "rgba(23, 50, 77, 0.40)",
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
