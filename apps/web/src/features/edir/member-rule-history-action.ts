"use server";

import { headers } from "next/headers";
import { getApiOrigin } from "../../lib/api-origin";

export async function loadMemberRuleHistory(tenantId: string, settingId: string) {
  try {
    const response = await fetch(
      `${getApiOrigin()}/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/rules-settings/${encodeURIComponent(settingId)}/versions`,
      {
        headers: { cookie: (await headers()).get("cookie") ?? "" },
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (response.ok) return { ok: true as const, value: await response.json() };
    const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
    return {
      ok: false as const,
      message:
        typeof body?.message === "string" && body.message !== "Not Found"
          ? body.message
          : "We couldn't load this rule's version history.",
    };
  } catch {
    return { ok: false as const, message: "The service is unavailable. Try again." };
  }
}
