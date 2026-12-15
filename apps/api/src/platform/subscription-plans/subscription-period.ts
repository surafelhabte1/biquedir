import type { Prisma } from "@biquedir/database";

/** EDIR plans bill per calendar term; EQUB plans bill per cycle (PER_CYCLE). */
export const EDIR_BILLING_INTERVALS = ["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "YEARLY"] as const;
export type EdirBillingInterval = typeof EDIR_BILLING_INTERVALS[number];

const INTERVAL_MONTHS: Record<EdirBillingInterval, number> = { MONTHLY: 1, QUARTERLY: 3, SEMI_ANNUAL: 6, YEARLY: 12 };

export function isEdirBillingInterval(value: string | null | undefined): value is EdirBillingInterval {
  return !!value && (EDIR_BILLING_INTERVALS as readonly string[]).includes(value);
}

/** Months in one EDIR billing period, or null for non-EDIR intervals. */
export function billingIntervalMonths(billingInterval: string | null | undefined): number | null {
  return isEdirBillingInterval(billingInterval) ? INTERVAL_MONTHS[billingInterval] : null;
}

/**
 * Monthly plans count SMS per Addis calendar month. Every longer plan
 * (3 months, 6 months, yearly) counts SMS over its whole subscription period.
 */
export function smsUsesSubscriptionTerm(billingInterval: string | null | undefined) {
  return isEdirBillingInterval(billingInterval) && billingInterval !== "MONTHLY";
}

/** Wording for the SMS allowance period, used in messages saved with skipped SMS. */
export function smsPeriodLabel(billingInterval: string | null | undefined) {
  switch (billingInterval) {
    case "YEARLY": return "subscription year";
    case "SEMI_ANNUAL": return "6-month subscription period";
    case "QUARTERLY": return "3-month subscription period";
    default: return "month";
  }
}

/**
 * Price of one additional EDIR member for a whole billing period. Yearly plans use
 * the yearly rate; monthly, 3-month and 6-month plans use the monthly rate times the
 * months in the period.
 */
export function edirMemberAddonRate(
  pricing: { edirAdditionalMemberMonthlyEtb: Prisma.Decimal | null; edirAdditionalMemberYearlyEtb: Prisma.Decimal | null } | null | undefined,
  billingInterval: string | null | undefined,
): Prisma.Decimal | null {
  if (!pricing) return null;
  if (billingInterval === "YEARLY") return pricing.edirAdditionalMemberYearlyEtb;
  const monthly = pricing.edirAdditionalMemberMonthlyEtb;
  const months = billingIntervalMonths(billingInterval) ?? 1;
  return monthly ? monthly.mul(months) : null;
}

/** Calculates the end of an EDIR billing period without overflowing short
 * months (for example, January 31 -> February 28). */
export function subscriptionPeriodEnd(startedAt: Date, billingInterval: string): Date | null {
  const months = billingIntervalMonths(billingInterval);
  if (months === null) return null;

  const result = new Date(startedAt);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

export function daysUntil(date: Date, now: Date): number {
  return Math.ceil((date.getTime() - now.getTime()) / 86_400_000);
}
