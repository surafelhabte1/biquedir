import { cookies } from "next/headers";
import { LOCALE_COOKIE, parseLocale, type Locale } from "./config";
import { translator, type Translate } from "./translate";
// Registers the dictionaries for server rendering.
import "./dictionaries";

export { dictionaryFor } from "./dictionaries";

/** The language chosen on this browser (English when none was chosen). */
export async function getLocale(): Promise<Locale> {
  return parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
}

/** Translator for server components. */
export async function getT(): Promise<Translate> {
  return translator(await getLocale());
}

/** Translator for a language already read on the server. */
export function serverTranslator(locale: Locale): Translate {
  return translator(locale);
}
