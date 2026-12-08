const addisDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Addis_Ababa",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Return the Addis Ababa calendar date as an ISO date, independent of host timezone. */
export function addisCalendarDate(value: Date = new Date()) {
  const parts = addisDateFormatter.formatToParts(value);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${read("year")}-${read("month")}-${read("day")}`;
}

/** A UTC-midnight Date that represents an Addis Ababa calendar date in date columns. */
export function addisDayStart(value: Date = new Date()) {
  return new Date(`${addisCalendarDate(value)}T00:00:00.000Z`);
}

/** UTC instant for midnight at the start of the Addis Ababa calendar day. */
export function addisInstantDayStart(value: Date = new Date()) {
  return new Date(`${addisCalendarDate(value)}T00:00:00+03:00`);
}
