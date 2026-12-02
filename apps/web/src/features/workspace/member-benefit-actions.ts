"use server";
import { headers } from "next/headers";
import { getApiOrigin } from "../../lib/api-origin";

export async function submitMemberDeathEvent(tenantId: string, body: unknown) {
  try {
    const response = await fetch(`${getApiOrigin()}/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/death-events`, {
      method: "POST", headers: { cookie: (await headers()).get("cookie") ?? "", "content-type": "application/json" },
      cache: "no-store", signal: AbortSignal.timeout(30_000), body: JSON.stringify(body),
    });
    if (response.ok) return { ok: true as const, value: await response.json() as unknown };
    const data = await response.json().catch(() => null) as { message?: unknown } | null;
    return { ok: false as const, message: typeof data?.message === "string" && data.message !== "Bad Request" ? data.message : response.status === 403 ? "This membership is unavailable for your account." : "Review the selected person and date, then try again." };
  } catch { return { ok: false as const, message: "The service is unavailable. Please try again." }; }
}
