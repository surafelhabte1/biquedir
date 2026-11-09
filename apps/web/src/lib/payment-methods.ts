/**
 * Cash is handed over in person; the two transfers cover every remote channel,
 * which is why there is no separate bank or mobile-money option.
 */
export const PAYMENT_METHODS = ["CASH", "MOBILE_TRANSFER", "BRANCH_TRANSFER"] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

const LABELS: Record<string, string> = {
  CASH: "Cash",
  MOBILE_TRANSFER: "Mobile transfer",
  BRANCH_TRANSFER: "Branch transfer",
  // Retired values kept readable so older records do not render as raw codes.
  BANK_TRANSFER: "Bank transfer",
  MOBILE_MONEY: "Mobile money",
  CHEQUE: "Cheque",
  OTHER: "Other",
};

export function paymentMethodLabel(method: string) {
  return LABELS[method] ?? method.replaceAll("_", " ").toLowerCase();
}

export const paymentMethodOptions = PAYMENT_METHODS.map(value => ({ value, label: LABELS[value] }));

/** Only a transfer carries a transaction id and supporting evidence. */
export function isTransfer(method: string) {
  return method !== "CASH";
}

/** What the payer is expected to attach, which differs by channel. */
export function evidenceHint(method: string) {
  if (method === "MOBILE_TRANSFER") return "Screenshot of the transfer.";
  if (method === "BRANCH_TRANSFER") return "Photo of the confirmation paper.";
  return undefined;
}
