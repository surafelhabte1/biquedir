import * as Localization from "expo-localization";
import AsyncStorage from "@react-native-async-storage/async-storage";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./locales/en.json";
import am from "./locales/am.json";

i18n.use(initReactI18next).init({
  compatibilityJSON: "v4",
  resources: {
    en: { translation: en },
    am: { translation: am },
  },
  lng: (
    (Localization as any).locale ??
    (Localization as any).locales?.[0]?.languageTag ??
    "en"
  ).split("-")[0],
  supportedLngs: ["en", "am"],
  fallbackLng: "en",
  interpolation: {
    escapeValue: false,
  },
});

export const languageStorageKey = "biquedir.language";
export const supportedLanguages = ["en", "am"] as const;
export type AppLanguage = (typeof supportedLanguages)[number];

export function isAppLanguage(value: string | null): value is AppLanguage {
  return supportedLanguages.some((language) => language === value);
}

export async function initializeLanguage() {
  try {
    const savedLanguage = await AsyncStorage.getItem(languageStorageKey);
    if (isAppLanguage(savedLanguage)) {
      await i18n.changeLanguage(savedLanguage);
    }
  } catch (error) {
    console.error("Could not load the saved language preference.", error);
  }
}

export async function changeAppLanguage(language: AppLanguage) {
  await AsyncStorage.setItem(languageStorageKey, language);
  await i18n.changeLanguage(language);
}

export default i18n;
