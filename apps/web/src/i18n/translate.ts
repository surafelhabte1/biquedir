import type { Locale } from "./config.ts";

export type TranslateVars = Record<string, string | number>;
/**
 * Translates an English UI string. The English text is the key, so any
 * string without an Amharic entry yet simply shows in English.
 * Placeholders such as {count} are filled from `vars`.
 */
export type Translate = ((text: string, vars?: TranslateVars) => string) & { readonly locale: Locale };
export type Dictionary = Readonly<Record<string, string>>;

// Dictionaries are registered rather than imported here, so the Amharic text is
// not bundled into every page's JavaScript. The server registers them in
// ./dictionaries.ts; the browser receives only the active language's
// dictionary from the root layout (see I18nProvider).
const dictionaries: Partial<Record<Locale, Dictionary>> = { en: {} };

export function registerDictionary(locale: Locale, dictionary: Dictionary) {
  dictionaries[locale] = dictionary;
}

export function translator(locale: Locale): Translate {
  const dictionary = dictionaries[locale] ?? {};
  const translate = (text: string, vars?: TranslateVars) => {
    const message = dictionary[text] ?? text;
    return vars ? message.replace(/\{(\w+)\}/g, (match, key: string) => key in vars ? String(vars[key]) : match) : message;
  };
  // The active language travels with t, so helpers can format dates to match.
  return Object.assign(translate, { locale });
}

/** Translates every value of a label map (e.g. enum value -> English label). */
export function translateValues<T extends Record<string, string>>(map: T, t: Translate): T {
  return Object.fromEntries(Object.entries(map).map(([key, value]) => [key, t(value)])) as T;
}
