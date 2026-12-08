/**
 * Ethiopian calendar and Ethiopian clock formatting, used for every date and time
 * shown in the app (both languages). Dates are calculated in Addis Ababa time;
 * plain "YYYY-MM-DD" values are calendar dates and are not shifted by time zone.
 *
 * Ethiopian clock: the day's hours are counted from 6 AM, so 7 AM is 1 o'clock
 * "in the morning" and 7 PM is 1 o'clock "in the evening".
 */
import type { Locale } from "./config.ts";

const TIME_ZONE = "Africa/Addis_Ababa";

const MONTHS: Record<Locale, readonly string[]> = {
  am: ["መስከረም", "ጥቅምት", "ኅዳር", "ታኅሣሥ", "ጥር", "የካቲት", "መጋቢት", "ሚያዝያ", "ግንቦት", "ሰኔ", "ሐምሌ", "ነሐሴ", "ጳጉሜ"],
  en: ["Meskerem", "Tikimt", "Hidar", "Tahsas", "Tir", "Yekatit", "Megabit", "Miyazya", "Ginbot", "Sene", "Hamle", "Nehase", "Pagume"],
};

const WEEKDAYS: Record<Locale, readonly string[]> = {
  am: ["እሑድ", "ሰኞ", "ማክሰኞ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ"],
  en: ["Ehud", "Segno", "Maksegno", "Rebue", "Hamus", "Arb", "Kidame"],
};

/** Ethiopian clock periods: night (12–6 AM), morning (6–12), day (12–6 PM), evening (6–12 PM). */
const PERIODS: Record<Locale, readonly [string, string, string, string]> = {
  am: ["ከሌሊቱ", "ከጠዋቱ", "ከቀኑ", "ከምሽቱ"],
  en: ["night", "morning", "afternoon", "evening"],
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

type Input = string | Date | null | undefined;

/** Today's Gregorian calendar date in Addis Ababa, for date-only inputs and limits. */
export function addisCalendarDate(value: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${read("year")}-${read("month")}-${read("day")}`;
}

function toDate(value: Input) {
  if (value === null || value === undefined || value === "") return null;
  const dateOnly = typeof value === "string" && DATE_ONLY.test(value);
  const date = value instanceof Date ? value : new Date(dateOnly ? `${value}T00:00:00Z` : value);
  return Number.isFinite(date.getTime()) ? { date, dateOnly } : null;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string) {
  let formatter = partsFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-u-ca-ethiopic", { timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit", hourCycle: "h23", weekday: "short" });
    partsFormatters.set(timeZone, formatter);
  }
  return formatter;
}

const WEEKDAY_INDEX: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Ethiopian year, month (1–13), day, weekday (0 = Sunday), and Addis Ababa hour/minute. */
export function ethiopianParts(value: Input) {
  const parsed = toDate(value);
  if (!parsed) return null;
  const parts = partsFormatter(parsed.dateOnly ? "UTC" : TIME_ZONE).formatToParts(parsed.date);
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return {
    year: Number(read("year")),
    month: Number(read("month")),
    day: Number(read("day")),
    weekday: WEEKDAY_INDEX[read("weekday")] ?? 0,
    hour: parsed.dateOnly ? null : Number(read("hour")) % 24,
    minute: parsed.dateOnly ? null : Number(read("minute")),
  };
}

export function ethiopianMonthName(month: number, locale: Locale) {
  return MONTHS[locale][month - 1] ?? String(month);
}

/** Ethiopian-clock time, e.g. "ከጠዋቱ 3:30" / "3:30 morning". */
export function formatEthiopianTime(value: Input, locale: Locale) {
  const parts = ethiopianParts(value);
  if (!parts || parts.hour === null || parts.minute === null) return "";
  const hour = ((parts.hour + 6) % 12) || 12;
  const period = PERIODS[locale][Math.floor(parts.hour / 6)]!;
  const clock = `${hour}:${String(parts.minute).padStart(2, "0")}`;
  return locale === "am" ? `${period} ${clock}` : `${clock} ${period}`;
}

export type EthiopianDateStyle = "date" | "dateTime" | "weekdayDate" | "weekdayDateTime" | "monthDay" | "monthYear" | "month";

/**
 * Formats a value in the Ethiopian calendar:
 * - date:            ኅዳር 22፣ 2019 · Hidar 22, 2019
 * - dateTime:        ኅዳር 22፣ 2019 ከጠዋቱ 3:30 · Hidar 22, 2019, 3:30 morning
 * - weekdayDate:     ማክሰኞ፣ ኅዳር 22፣ 2019 · Maksegno, Hidar 22, 2019
 * - monthDay:        ኅዳር 22 · Hidar 22
 * - monthYear:       ኅዳር 2019 · Hidar 2019
 * - month:           ኅዳር · Hidar
 */
export function formatEthiopian(value: Input, locale: Locale, style: EthiopianDateStyle = "date", fallback = "-") {
  const parts = ethiopianParts(value);
  if (!parts) return fallback;
  const month = ethiopianMonthName(parts.month, locale);
  if (style === "month") return month;
  if (style === "monthYear") return `${month} ${parts.year}`;
  if (style === "monthDay") return `${month} ${parts.day}`;
  const date = locale === "am" ? `${month} ${parts.day}፣ ${parts.year}` : `${month} ${parts.day}, ${parts.year}`;
  const withWeekday = style === "weekdayDate" || style === "weekdayDateTime"
    ? `${WEEKDAYS[locale][parts.weekday]}${locale === "am" ? "፣" : ","} ${date}`
    : date;
  if (style === "dateTime" || style === "weekdayDateTime") {
    const time = formatEthiopianTime(value, locale);
    if (time) return locale === "am" ? `${withWeekday} ${time}` : `${withWeekday}, ${time}`;
  }
  return withWeekday;
}

/** Sortable key of the Ethiopian month a value falls in, e.g. "2019-03". */
export function ethiopianMonthKey(value: Input) {
  const parts = ethiopianParts(value);
  return parts ? `${parts.year}-${String(parts.month).padStart(2, "0")}` : "0000-00";
}

/** Label for a key made by ethiopianMonthKey, e.g. "ኅዳር 2019". */
export function ethiopianMonthKeyLabel(key: string, locale: Locale) {
  const [year, month] = key.split("-").map(Number);
  return year && month ? `${ethiopianMonthName(month, locale)} ${year}` : key;
}

/** Ethiopian-clock label for a plain "HH:MM" time of day (Addis Ababa), e.g. "09:30" -> "ከጠዋቱ 3:30". */
export function formatEthiopianClock(value: string | null | undefined, locale: Locale) {
  if (!value || !/^\d{1,2}:\d{2}/.test(value)) return value ?? "";
  const [hour, minute] = value.split(":");
  return formatEthiopianTime(`2000-01-01T${hour!.padStart(2, "0")}:${minute!.slice(0, 2)}:00+03:00`, locale);
}
