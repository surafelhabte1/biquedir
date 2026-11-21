import { appFonts } from "@/assets/fonts/fonts";
import { MD3DarkTheme, type MD3Theme } from "react-native-paper";

export const darkTheme: MD3Theme = {
  ...MD3DarkTheme,
  fonts: appFonts,
  roundness: 3,

  colors: {
    ...MD3DarkTheme.colors,

    primary: "#38BDF8",
    onPrimary: "#08212E",
    primaryContainer: "#12374A",
    onPrimaryContainer: "#BAE6FD",

    secondary: "#0EA5E9",
    onSecondary: "#062A3B",
    secondaryContainer: "#17384A",
    onSecondaryContainer: "#BAE6FD",

    tertiary: "#7DD3FC",
    onTertiary: "#08212E",
    tertiaryContainer: "#17384A",
    onTertiaryContainer: "#BAE6FD",

    error: "#F87171",
    onError: "#FFFFFF",
    errorContainer: "#451F24",
    onErrorContainer: "#FCA5A5",

    background: "#0A1722",
    onBackground: "#E6F0F7",

    surface: "#102535",
    onSurface: "#E6F0F7",
    surfaceVariant: "#1B3546",
    onSurfaceVariant: "#A4B8C6",

    outline: "#33536A",
    outlineVariant: "#22404F",

    shadow: "#000000",
    scrim: "#000000",

    inverseSurface: "#E6F0F7",
    inverseOnSurface: "#0A1722",
    inversePrimary: "#087EA4",

    elevation: {
      level0: "transparent",
      level1: "#122B3C",
      level2: "#163245",
      level3: "#1A394D",
      level4: "#1C3D52",
      level5: "#20465C",
    },

    surfaceDisabled: "rgba(230, 240, 247, 0.12)",
    onSurfaceDisabled: "rgba(230, 240, 247, 0.38)",
    backdrop: "rgba(10, 23, 34, 0.60)",
  },
};

// See light-theme.ts's statusColors comment - same reasoning, kept as a
// sibling export rather than inside darkTheme.colors.
export const statusColors = {
  success: { bgColor: "#123524", textColor: "#4ADE80" },
  active: { bgColor: "#1B4A2A", textColor: "#4ADE80" },
  danger: { bgColor: "#3B1010", textColor: "#F88080" },
  warning: { bgColor: "#3B2F0A", textColor: "#FACC15" },
  neutral: { bgColor: "#232B27", textColor: "#94A3A8" },
  admin: { bgColor: "#2E1065", textColor: "#C4B5FD" },
};
