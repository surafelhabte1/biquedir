import { parseLocale } from "./config.ts";
import { translator } from "./translate.ts";

/**
 * Translates a message produced in browser-only code (event handlers, fetch
 * error handling) using the page's current language. Returns the text
 * unchanged on the server.
 */
export function translateClientMessage(message: string): string {
  if (typeof document === "undefined") return message;
  return translator(parseLocale(document.documentElement.lang))(message);
}
