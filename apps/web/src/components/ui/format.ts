/** Format a money amount with currency symbol. */
export function money(amount: string | number, currency = "ETB") {
  return new Intl.NumberFormat("en-ET", { style: "currency", currency }).format(Number(amount));
}

export function formatDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(date)
    : "Unavailable";
}
