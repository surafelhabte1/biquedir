import { BadRequestException } from "@nestjs/common";
import { prisma } from "@biquedir/database";
import { normalizePhone } from "../../comms/sms-test-mode.js";
import {
  MAX_WRONG_TRIES,
  RESEND_COOLDOWN_MS,
  newOtpCode,
  otpProvider,
  parseSmsPending,
  sendOtpSms,
  smsCodeMatches,
  smsPendingValue,
} from "../../platform/credential-setup/otp-sms.js";

// A six-digit code, sent by SMS to the officer finishing a cycle, confirms the close.
// Stored like the password-setup OTP: only a hash and a wrong-try count, never the code.

const OTP_LIFETIME_MS = 10 * 60 * 1000;
/** Local/demo fallback when SMS is not configured (refused in production). */
const DEMO_OTP = "123456";

const identifierOf = (cycleId: string, userId: string) =>
  `equb-finish:${cycleId}:${userId}`;

export async function requestFinishOtp(
  cycleId: string,
  userId: string,
  phone: string | null,
) {
  if (!phone)
    throw new BadRequestException(
      "Add a phone number to your account to receive the confirmation code.",
    );
  const e164 = normalizePhone(phone);
  const provider = otpProvider(e164, false);
  const identifier = identifierOf(cycleId, userId);
  if (provider === "SMS") {
    // Each code is a paid SMS: one per officer per minute.
    const recent = await prisma.authVerification.findFirst({
      where: {
        identifier,
        createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) },
      },
      select: { id: true },
    });
    if (recent)
      throw new BadRequestException(
        "A code was just sent. Wait a minute before asking for a new one.",
      );
  }
  const code = provider === "SMS" ? newOtpCode() : null;
  await prisma.authVerification.deleteMany({ where: { identifier } });
  const created = await prisma.authVerification.create({
    data: {
      identifier,
      value: code ? smsPendingValue(identifier, code) : "PENDING",
      expiresAt: new Date(Date.now() + OTP_LIFETIME_MS),
    },
    select: { id: true },
  });
  if (code) {
    try {
      await sendOtpSms(e164, code);
    } catch {
      await prisma.authVerification.deleteMany({ where: { id: created.id } });
      throw new BadRequestException(
        "The code could not be sent. Please try again.",
      );
    }
  }
  return {
    sent: true,
    demo: provider === "DEMO",
    phoneHint: e164.slice(-4),
    expiresInSeconds: OTP_LIFETIME_MS / 1000,
  };
}

/** Throws unless the code is right; returns the row id to drop once the close succeeds. */
export async function verifyFinishOtp(
  cycleId: string,
  userId: string,
  code: unknown,
) {
  const value = String(code ?? "").trim();
  if (!/^\d{6}$/.test(value))
    throw new BadRequestException("Enter the six-digit code.");
  const identifier = identifierOf(cycleId, userId);
  const verification = await prisma.authVerification.findFirst({
    where: { identifier, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!verification)
    throw new BadRequestException("Request a new code and try again.");
  const pending = parseSmsPending(verification.value);
  if (pending) {
    if (!smsCodeMatches(identifier, value, pending.hash)) {
      const wrongTries = pending.wrongTries + 1;
      if (wrongTries >= MAX_WRONG_TRIES) {
        await prisma.authVerification.deleteMany({
          where: { id: verification.id },
        });
        throw new BadRequestException("Too many wrong codes. Request a new code.");
      }
      await prisma.authVerification.update({
        where: { id: verification.id },
        data: { value: `PENDING:SMS:${wrongTries}:${pending.hash}` },
      });
      throw new BadRequestException("The code is incorrect or has expired.");
    }
  } else if (value !== DEMO_OTP) {
    throw new BadRequestException("The code is incorrect or has expired.");
  }
  return verification.id;
}

export async function consumeFinishOtp(id: string) {
  await prisma.authVerification.deleteMany({ where: { id } });
}
