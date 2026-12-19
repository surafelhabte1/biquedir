"use client";

import { createContext, useContext, useMemo } from "react";
import type { Locale } from "./config";
import { registerDictionary, translator, type Dictionary, type Translate } from "./translate";

const LocaleContext = createContext<Locale>("en");

/**
 * Provides the active language selected for the application to client components.
 * `messages` is that language's dictionary, sent from the server only when needed
 * (none for English), so the browser never downloads every language.
 */
export function I18nProvider({ locale, messages, children }: { locale: Locale; messages?: Dictionary; children: React.ReactNode }) {
  // Registered before children render, so useT and translateClientMessage see it
  // during hydration.
  if (messages) registerDictionary(locale, messages);
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

/** Translator for client components. */
export function useT(): Translate {
  const locale = useLocale();
  return useMemo(() => translator(locale), [locale]);
}
