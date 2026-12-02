"use client";

import { createContext, useContext, useMemo } from "react";
import type { Locale } from "./config";
import { translator, type Translate } from "./translate";

const LocaleContext = createContext<Locale>("en");

/**
 * Provides the active language to client components. Nest one with
 * locale="en" to keep a section (e.g. Platform Administration) in English.
 */
export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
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
