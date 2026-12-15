// Server side only: imported by ./server.ts. Client components must not import
// this file, or the full Amharic text is bundled into the browser again.
import type { Locale } from "./config.ts";
import { am } from "./messages/am.ts";
import { amEdir } from "./messages/am-edir.ts";
import { amEqub } from "./messages/am-equb.ts";
import { amErrors } from "./messages/am-errors.ts";
import { amPlatform } from "./messages/am-platform.ts";
import { registerDictionary, type Dictionary } from "./translate.ts";

const amharic: Dictionary = { ...amErrors, ...amEqub, ...amEdir, ...amPlatform, ...am };
registerDictionary("am", amharic);

/** The dictionary the browser needs for this language (none for English). */
export function dictionaryFor(locale: Locale): Dictionary | undefined {
  return locale === "am" ? amharic : undefined;
}
