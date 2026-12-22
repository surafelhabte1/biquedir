// AfroMessage SMS gateway client. Framework-agnostic (not a Nest provider) so it can be reused
// outside the DI container, and the single place that knows AfroMessage's HTTP contract.
//
//   - No API key configured: returns { skipped: true } without throwing.
//   - 15s timeout per attempt; up to 3 attempts, retrying only transient failures
//     (network/timeout, HTTP 429/502/503/504) with jittered exponential backoff.
//   - A provider response of acknowledge !== "success" is a permanent rejection
//     (invalid number, no credit, unapproved sender): throw, no retry.
//   - Success: returns { sent: true, providerReference }.

import { SMS_TEST_BODY, normalizePhone, smsTestBodyEnabled, smsTestRecipients } from "./sms-test-mode.js";

const BASE_URL = process.env.AFROMESSAGE_BASE_URL ?? "https://api.afromessage.com/api";
const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_ATTEMPTS = 3;
const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

export class AfroMessageError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly payload?: unknown,
  ) {
    super(message);
    this.name = "AfroMessageError";
  }
}

export interface SendSmsResult {
  /** True only when the provider acknowledged success. */
  sent: boolean;
  /** True when the send was skipped because no API key is configured (not an error). */
  skipped?: boolean;
  /** True when test mode allows only listed numbers and this one is not listed. Never retried. */
  notTestRecipient?: boolean;
  /** Provider message id for the delivery ledger, when available. */
  providerReference?: string;
}

interface AfroMessageEnvelope {
  acknowledge?: string;
  response?: { message_id?: string; status?: string; errors?: unknown } | null;
  error?: unknown;
}

export async function sendSms({
  to,
  message,
  testMessage,
}: {
  to: string;
  message: string;
  /** Body used instead of SMS_TEST_BODY while the test body is on (e.g. the test body plus an OTP code). */
  testMessage?: string;
}): Promise<SendSmsResult> {
  const apiKey = process.env.AFROMESSAGE_API_KEY;
  if (!apiKey) {
    // Graceful skip: a missing key must never break the flow that queued the SMS.
    return { sent: false, skipped: true };
  }

  // Test mode: only listed numbers are texted, and the body can be replaced.
  const allowed = smsTestRecipients();
  if (allowed && !allowed.has(normalizePhone(to))) return { sent: false, notTestRecipient: true };
  const body: Record<string, unknown> = { to, message: smsTestBodyEnabled() ? (testMessage ?? SMS_TEST_BODY) : message };
  if (process.env.AFROMESSAGE_SENDER_NAME) body.sender = process.env.AFROMESSAGE_SENDER_NAME;
  if (process.env.AFROMESSAGE_IDENTIFIER_ID) body.from = process.env.AFROMESSAGE_IDENTIFIER_ID;

  const result = await postWithRetry(apiKey, body);
  if (result.acknowledge !== "success") {
    // Reached the provider but was rejected — resending will not help.
    throw new AfroMessageError(
      typeof result.error === "string" ? result.error : `acknowledge="${result.acknowledge ?? "unknown"}"`,
      undefined,
      result,
    );
  }
  return { sent: true, providerReference: result.response?.message_id ?? undefined };
}

async function postWithRetry(
  apiKey: string,
  body: Record<string, unknown>,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
): Promise<AfroMessageEnvelope> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await postOnce(apiKey, body);
    } catch (error) {
      const retryable =
        error instanceof AfroMessageError &&
        (error.statusCode === undefined || RETRYABLE_STATUS.has(error.statusCode));
      if (attempt >= maxAttempts || !retryable) throw error;
      const base = Math.min(1000 * 3 ** (attempt - 1), 8000);
      const delay = Math.round(base * (0.75 + Math.random() * 0.5)); // jitter
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

async function postOnce(apiKey: string, body: Record<string, unknown>): Promise<AfroMessageEnvelope> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(`${BASE_URL}/send`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json;charset=UTF-8",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
    });
    const text = await response.text();
    let parsed: AfroMessageEnvelope;
    try {
      parsed = JSON.parse(text) as AfroMessageEnvelope;
    } catch {
      parsed = { acknowledge: "error", error: text.slice(0, 500) };
    }
    if (!response.ok) {
      // 4xx/5xx carry a statusCode so the retry policy can tell transient from permanent.
      throw new AfroMessageError(`HTTP ${response.status}`, response.status, parsed);
    }
    return parsed;
  } catch (error) {
    if (error instanceof AfroMessageError) throw error;
    // Network/timeout: statusCode undefined ⇒ treated as retryable. Node's fetch hides the
    // real reason in error.cause, so read it for a useful message.
    const cause = (error as { cause?: { message?: string } } | undefined)?.cause;
    throw new AfroMessageError(
      controller.signal.aborted
        ? `timed out after ${DEFAULT_TIMEOUT_MS}ms`
        : cause?.message ?? (error instanceof Error ? error.message : String(error)),
    );
  } finally {
    clearTimeout(timeout);
  }
}
