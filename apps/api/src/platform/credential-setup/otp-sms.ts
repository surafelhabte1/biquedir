import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { ServiceUnavailableException } from "@nestjs/common";
import { sendSms } from "../../comms/sms-sender.js";
import { normalizePhone, smsTestBodyWith, smsTestRecipients } from "../../comms/sms-test-mode.js";

// Password-setup OTP sent through AfroMessage (the same gateway as every other SMS).
// The code is never stored: the verification row keeps only a hash and a wrong-try count,
//   PENDING:SMS:<wrong tries>:<sha256 hex>
// and the row is dropped after MAX_WRONG_TRIES wrong codes.

export const MAX_WRONG_TRIES = 5;
/** A new code for the same phone can be asked for only after this long (each one is a paid SMS). */
export const RESEND_COOLDOWN_MS = 60 * 1000;
const PREFIX = "PENDING:SMS:";

export type OtpProvider = "TWILIO" | "SMS" | "DEMO";

/**
 * TWILIO when configured; else SMS (AfroMessage) when its key is set and, in SMS test mode,
 * the phone is a test number; else DEMO (fixed code, refused in production).
 */
export function otpProvider(e164: string, twilioConfigured: boolean): OtpProvider {
  if (twilioConfigured) return "TWILIO";
  if (process.env.AFROMESSAGE_API_KEY) {
    const allowed = smsTestRecipients();
    if (!allowed || allowed.has(normalizePhone(e164))) return "SMS";
  }
  if (process.env.NODE_ENV === "production") {
    throw new ServiceUnavailableException("Phone verification is not configured. Contact support.");
  }
  return "DEMO";
}

const hashOf = (identifier: string, code: string) =>
  createHash("sha256").update(`${identifier}:${code}`).digest("hex");

export const newOtpCode = () => randomInt(0, 1_000_000).toString().padStart(6, "0");

export const smsPendingValue = (identifier: string, code: string, wrongTries = 0) =>
  `${PREFIX}${wrongTries}:${hashOf(identifier, code)}`;

/** The stored hash and wrong-try count of an SMS code, or null for a Twilio/demo row ("PENDING"). */
export function parseSmsPending(value: string): { wrongTries: number; hash: string } | null {
  if (!value.startsWith(PREFIX)) return null;
  const [tries, hash] = value.slice(PREFIX.length).split(":");
  return { wrongTries: Number(tries) || 0, hash: hash ?? "" };
}

export function smsCodeMatches(identifier: string, code: string, hash: string) {
  const expected = Buffer.from(hash, "hex");
  const actual = Buffer.from(hashOf(identifier, code), "hex");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function sendOtpSms(e164: string, code: string) {
  const result = await sendSms({
    to: e164,
    message: `Your BiqueDir verification code is ${code}. It expires in 10 minutes. Do not share it with anyone.`,
    // SMS test mode: the test body, with the code as its last line.
    testMessage: smsTestBodyWith(`code ="${code}"`),
  });
  if (!result.sent) throw new Error("The OTP SMS was not sent.");
}
