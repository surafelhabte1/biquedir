import { formatEthiopian } from "../../i18n/ethiopian.ts";

/** Format a money amount with currency symbol. */
export function money(amount: string | number, currency = "ETB") {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(amount));
}

/** Formats a date in the Ethiopian calendar; pass the active locale ("am") for Amharic month names. */
export function formatDate(value: string, locale: "en" | "am" = "en") {
  return formatEthiopian(value, locale, "date", locale === "am" ? "አይገኝም" : "Unavailable");
}
