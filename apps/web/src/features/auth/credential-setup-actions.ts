"use server";
import { getApiOrigin } from "../../lib/api-origin";

async function request(path: string, body: unknown) {
  try {
    const response = await fetch(`${getApiOrigin()}/api/credential-setup/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json().catch(() => null) as { message?: string | string[]; demoCode?: string; token?: string } | null;
    if (!response.ok) {
      const message = Array.isArray(result?.message) ? result?.message[0] : result?.message;
      return { ok: false as const, message: message || "We couldn't complete this step. Check your details and try again." };
    }
    return { ok: true as const, demoCode: result?.demoCode, token: result?.token };
  } catch {
    return { ok: false as const, message: "The credential setup service is unavailable. Please try again." };
  }
}

export async function requestCredentialOtp(phone: string) {
  return request("otp/request", { phone });
}

export async function verifyCredentialOtp(phone: string, code: string) {
  return request("otp/verify", { phone, code });
}

export async function completeCredentialSetup(phone: string, token: string, password: string) {
  const result = await request("password", { phone, token, password });
  return result.ok ? { ok: true as const } : result;
}
