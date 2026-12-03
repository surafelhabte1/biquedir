import type { Locale } from "./config.ts";
import { am } from "./messages/am.ts";
import { amEdir } from "./messages/am-edir.ts";
import { amEqub } from "./messages/am-equb.ts";
import { amErrors } from "./messages/am-errors.ts";
import { amPlatform } from "./messages/am-platform.ts";

export type TranslateVars = Record<string, string | number>;
/**
 * Translates an English UI string. The English text is the key, so any
 * string without an Amharic entry yet simply shows in English.
 * Placeholders such as {count} are filled from `vars`.
 */
export type Translate = ((text: string, vars?: TranslateVars) => string) & { readonly locale: Locale };

const dictionaries: Record<Locale, Readonly<Record<string, string>>> = { en: {}, am: { ...amErrors, ...amEqub, ...amEdir, ...amPlatform, ...am } };

export function translator(locale: Locale): Translate {
  const dictionary = dictionaries[locale];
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
