import { appFonts } from "@/assets/fonts/fonts";
import { MD3DarkTheme, type MD3Theme } from "react-native-paper";

export const darkTheme: MD3Theme = {
  ...MD3DarkTheme,
  fonts: appFonts,

  colors: {
    ...MD3DarkTheme.colors,

    primary: "#0DBF6E",
    onPrimary: "#FFFFFF",
    primaryContainer: "#1A3828",
    onPrimaryContainer: "#80E6B6",

    secondary: "#0DBF6E",
    onSecondary: "#0D1F14",
    secondaryContainer: "#1A3828",
    onSecondaryContainer: "#80E6B6",

    tertiary: "#26C485",
    onTertiary: "#0D1F14",
    tertiaryContainer: "#1A3828",
    onTertiaryContainer: "#80E6B6",

    error: "#F44336",
    onError: "#FFFFFF",
    errorContainer: "#3B1010",
    onErrorContainer: "#F88080",

    background: "#0D1F17",
    onBackground: "#E8F5EE",

    surface: "#122B1E",
    onSurface: "#E8F5EE",
    surfaceVariant: "#1A3828",
    onSurfaceVariant: "#7AAF8A",

    outline: "#1E3A28",
    outlineVariant: "#1A3828",

    shadow: "#000000",
    scrim: "#000000",

    inverseSurface: "#E8F5EE",
    inverseOnSurface: "#0D1F17",
    inversePrimary: "#0DBF6E",

    elevation: {
      level0: "transparent",
      level1: "#16311F",
      level2: "#193825",
      level3: "#1C3F2B",
      level4: "#1D412D",
      level5: "#204830",
    },

    surfaceDisabled: "rgba(232, 245, 238, 0.12)",
    onSurfaceDisabled: "rgba(232, 245, 238, 0.38)",
    backdrop: "rgba(13, 31, 20, 0.60)",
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
