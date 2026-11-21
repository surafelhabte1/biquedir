/** Calculates the end of an EDIR monthly/yearly billing period without
 * overflowing short months (for example, January 31 -> February 28). */
export function subscriptionPeriodEnd(startedAt: Date, billingInterval: string): Date | null {
  const months = billingInterval === "MONTHLY" ? 1 : billingInterval === "YEARLY" ? 12 : null;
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
