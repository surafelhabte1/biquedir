import type { MD3Theme } from "react-native-paper";
import { MD3LightTheme } from "react-native-paper";

export const appFonts: MD3Theme["fonts"] = {
  ...MD3LightTheme.fonts,

  displayLarge: {
    ...MD3LightTheme.fonts.displayLarge,
    fontFamily: "PlusJakartaSansBold",
  },

  displayMedium: {
    ...MD3LightTheme.fonts.displayMedium,
    fontFamily: "PlusJakartaSansBold",
  },

  displaySmall: {
    ...MD3LightTheme.fonts.displaySmall,
    fontFamily: "PlusJakartaSansBold",
  },

  headlineLarge: {
    ...MD3LightTheme.fonts.headlineLarge,
    fontFamily: "PlusJakartaSansBold",
  },

  headlineMedium: {
    ...MD3LightTheme.fonts.headlineMedium,
    fontFamily: "PlusJakartaSansSemiBold",
  },

  headlineSmall: {
    ...MD3LightTheme.fonts.headlineSmall,
    fontFamily: "PlusJakartaSansSemiBold",
  },

  titleLarge: {
    ...MD3LightTheme.fonts.titleLarge,
    fontFamily: "PlusJakartaSansSemiBold",
  },

  titleMedium: {
    ...MD3LightTheme.fonts.titleMedium,
    fontFamily: "PlusJakartaSansMedium",
  },

  titleSmall: {
    ...MD3LightTheme.fonts.titleSmall,
    fontFamily: "PlusJakartaSansMedium",
  },

  bodyLarge: {
    ...MD3LightTheme.fonts.bodyLarge,
    fontFamily: "PlusJakartaSans",
  },

  bodyMedium: {
    ...MD3LightTheme.fonts.bodyMedium,
    fontFamily: "PlusJakartaSans",
  },

  bodySmall: {
    ...MD3LightTheme.fonts.bodySmall,
    fontFamily: "PlusJakartaSans",
  },

  labelLarge: {
    ...MD3LightTheme.fonts.labelLarge,
    fontFamily: "PlusJakartaSansSemiBold",
  },

  labelMedium: {
    ...MD3LightTheme.fonts.labelMedium,
    fontFamily: "PlusJakartaSansMedium",
  },

  labelSmall: {
    ...MD3LightTheme.fonts.labelSmall,
    fontFamily: "PlusJakartaSansMedium",
  },
};