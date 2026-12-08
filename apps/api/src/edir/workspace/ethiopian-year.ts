import { addisCalendarDate } from "../../bootstrap/time.js";

/**
 * Ethiopian calendar helpers for financial summaries. The Ethiopian year starts on
 * Meskerem 1 (11 September, or 12 September before a Gregorian leap year) and has
 * 12 months of 30 days plus Pagume (5 or 6 days).
 */
const partsFormatter = new Intl.DateTimeFormat("en-u-ca-ethiopic", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });

/** Ethiopian year/month/day of a calendar date given as "YYYY-MM-DD". */
export function ethiopianDateParts(isoDate: string) {
  const parts = partsFormatter.formatToParts(new Date(`${isoDate}T00:00:00Z`));
  const read = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: read("year"), month: read("month"), day: read("day") };
}

/** Today's calendar date in Addis Ababa, as "YYYY-MM-DD". */
export function addisDate(now: Date) {
  return addisCalendarDate(now);
}

/** The current Ethiopian year and the Gregorian date ("YYYY-MM-DD") of its Meskerem 1. */
export function ethiopianYearStart(now: Date) {
  const today = addisDate(now);
  const gregorianYear = Number(today.slice(0, 4));
  for (const year of [gregorianYear, gregorianYear - 1]) {
    for (const day of ["11", "12"]) {
      const candidate = `${year}-09-${day}`;
      const parts = ethiopianDateParts(candidate);
      if (parts.month === 1 && parts.day === 1 && candidate <= today) return { ethiopianYear: parts.year, startDate: candidate, today };
    }
  }
  throw new Error("Could not determine the Ethiopian year start.");
}

/** Sortable Ethiopian month key ("2019-03") for a "YYYY-MM-DD" calendar date. */
export function ethiopianMonthKeyOf(isoDate: string) {
  const { year, month } = ethiopianDateParts(isoDate);
  return `${year}-${String(month).padStart(2, "0")}`;
}
