"use server";
import { headers } from "next/headers";
import { getApiOrigin } from "../../lib/api-origin";

/** The browser's address, so the API can limit checks per person and not per web server. */
async function clientIp() {
  const list = await headers();
  return list.get("x-forwarded-for")?.split(",")[0]?.trim() || list.get("x-real-ip") || "";
}

async function request(path: string, body: unknown) {
  try {
    const response = await fetch(`${getApiOrigin()}/api/credential-setup/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-client-ip": await clientIp() },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json().catch(() => null) as { message?: string | string[]; code?: string; token?: string; demo?: boolean; accountExists?: boolean } | null;
    if (!response.ok) {
      const message = Array.isArray(result?.message) ? result?.message[0] : result?.message;
      return {
        ok: false as const,
        message: message || "We couldn't complete this step. Check your details and try again.",
        // An existing account: the code was right, and this token lets its owner set a new password.
        ...(result?.code === "ACCOUNT_ALREADY_EXISTS" && result.token ? { existingAccountToken: result.token } : {}),
      };
    }
    return { ok: true as const, token: result?.token, demo: result?.demo, accountExists: result?.accountExists };
  } catch {
    return { ok: false as const, message: "The credential setup service is unavailable. Please try again." };
  }
}

export async function checkCredentialAccount(phone: string) {
  return request("account-check", { phone });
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
