/** EDIR plan billing intervals, shortest first. EQUB plans bill PER_CYCLE. */
export const EDIR_BILLING_INTERVALS = ["MONTHLY", "QUARTERLY", "SEMI_ANNUAL", "YEARLY"] as const;
export type EdirBillingInterval = typeof EDIR_BILLING_INTERVALS[number];
export type PlanBillingInterval = EdirBillingInterval | "PER_CYCLE";

export function isEdirBillingInterval(value: string | null | undefined): value is EdirBillingInterval {
  return !!value && (EDIR_BILLING_INTERVALS as readonly string[]).includes(value);
}

/** Sort position of an interval (unknown values last). */
export function billingIntervalRank(value: string | null | undefined) {
  const index = (EDIR_BILLING_INTERVALS as readonly string[]).indexOf(value ?? "");
  return index < 0 ? EDIR_BILLING_INTERVALS.length : index;
}

/** English source strings; pass them through t(). */
export function billingIntervalLabel(value: string | null | undefined) {
  switch (value) {
    case "QUARTERLY": return "Every 3 months";
    case "SEMI_ANNUAL": return "Every 6 months";
    case "YEARLY": return "Yearly";
    case "PER_CYCLE": return "Per cycle";
    default: return "Monthly";
  }
}

/** Short tab/name label: Monthly, 3 months, 6 months, Yearly. */
export function billingIntervalShortLabel(value: string | null | undefined) {
  switch (value) {
    case "QUARTERLY": return "3 months";
    case "SEMI_ANNUAL": return "6 months";
    case "YEARLY": return "Yearly";
    default: return "Monthly";
  }
}

/** The unit shown after a price: "month", "3 months", "6 months", "year". */
export function billingPeriodUnit(value: string | null | undefined) {
  switch (value) {
    case "QUARTERLY": return "3 months";
    case "SEMI_ANNUAL": return "6 months";
    case "YEARLY": return "year";
    default: return "month";
  }
}

/** Label for the SMS allowance of one billing period. */
export function includedSmsLabel(value: string | null | undefined) {
  switch (value) {
    case "QUARTERLY": return "Included SMS / 3 months";
    case "SEMI_ANNUAL": return "Included SMS / 6 months";
    case "YEARLY": return "Included SMS / year";
    default: return "Included SMS / month";
  }
}

/** Label for the plan price field in the plan editor. */
export function priceFieldLabel(value: string | null | undefined) {
  switch (value) {
    case "QUARTERLY": return "Price (ETB per 3 months)";
    case "SEMI_ANNUAL": return "Price (ETB per 6 months)";
    case "YEARLY": return "Price (ETB per year)";
    default: return "Price (ETB per month)";
  }
}
