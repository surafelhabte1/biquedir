/** Format a money amount with currency symbol. */
export function money(amount: string | number, currency = "ETB") {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(amount));
}

/** Formats a date; pass the active locale ("am") for Amharic month names. */
export function formatDate(value: string, locale: "en" | "am" = "en") {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat(locale === "am" ? "am-ET" : "en", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(date)
    : locale === "am" ? "አይገኝም" : "Unavailable";
}
