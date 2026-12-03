/** Languages the EDIR and EQUB workspaces can be shown in. */
export type Locale = "en" | "am";

export const LOCALES: readonly Locale[] = ["en", "am"];

/** Cookie that remembers the language chosen on this browser. */
export const LOCALE_COOKIE = "biquedir-locale";

export function parseLocale(value: string | null | undefined): Locale {
  return value === "am" ? "am" : "en";
}

/** Locale tag for Intl date formatting (Amharic month and weekday names). */
export function dateLocale(locale: Locale) {
  return locale === "am" ? "am-ET" : "en";
}
