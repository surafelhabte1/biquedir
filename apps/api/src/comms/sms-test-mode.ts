// Temporary SMS test mode, used while the app borrows another application's
// AfroMessage key. Both settings live in .env and are read on every send:
//
//   SMS_TEST_RECIPIENTS   Comma-separated phone numbers (any format: 09…, +2519…, 2519…).
//                         When set, ONLY these numbers are texted; every other SMS is
//                         marked SKIPPED and never sent. Empty or missing = no restriction.
//   SMS_TEST_BODY_ENABLED "true" replaces the body of every SMS with SMS_TEST_BODY below,
//                         so a test never sends real member details.
//
// Remove both from .env (or this file and its two uses) when the dedicated key is in place.

export const SMS_TEST_BODY = [
  "Dear customer, invoice 000375 cancelled.",
  "",
  "app.bos.et",
  "BOS Platform",
  "Created By GSF",
].join("\n");

/** The test body with one extra last line, e.g. the OTP code: code ="483920". */
export const smsTestBodyWith = (lastLine: string) => `${SMS_TEST_BODY}\n${lastLine}`;

/** One form for any Ethiopian number: +2519XXXXXXXX / +2517XXXXXXXX. Other numbers keep their digits. */
export function normalizePhone(value: string) {
  const digits = value.replace(/[^\d+]/g, "");
  if (/^\+251\d{9}$/.test(digits)) return digits;
  if (/^251\d{9}$/.test(digits)) return `+${digits}`;
  if (/^0\d{9}$/.test(digits)) return `+251${digits.slice(1)}`;
  if (/^[79]\d{8}$/.test(digits)) return `+251${digits}`;
  return digits;
}

/** The test numbers, or null when sending is not restricted. */
export function smsTestRecipients(): Set<string> | null {
  const list = (process.env.SMS_TEST_RECIPIENTS ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  return list.length ? new Set(list.map(normalizePhone)) : null;
}

export const smsTestBodyEnabled = () => (process.env.SMS_TEST_BODY_ENABLED ?? "").trim().toLowerCase() === "true";
