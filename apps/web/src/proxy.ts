import { NextResponse, type NextRequest } from "next/server";
import type { WorkspaceResolution } from "../../../packages/contracts/src/platform/workspace-resolution.ts";
import { getApiOrigin } from "./lib/api-origin.ts";
import {
  isUuid,
  longWorkspacePath,
  parseLongWorkspacePath,
  parseShortWorkspacePath,
  shortWorkspacePath,
  workspaceCodesFrom,
  type CycleNumber,
  type WorkspaceCode,
  type WorkspaceProductKey,
} from "./lib/workspace-url.ts";

// Short workspace URLs: /edir/ED_0037/benefits instead of
// /workspace/{tenantId}/edir/benefits?edir={workspaceId}, and on EQUB pages ?cycle=2 instead of
// the cycle's UUID.
//
// - A short URL is rewritten to the long one, so the pages are unchanged.
// - An old long URL (bookmarks, notification links, links not yet converted) is redirected to
//   the short one. Only page loads are redirected; form posts and server actions are not.
//
// Codes, cycle numbers and IDs never change, so the mappings are kept in memory. They are not
// permissions: every page still checks the signed-in user's access exactly as before.
const byCode = new Map<string, WorkspaceCode>();
const byId = new Map<string, WorkspaceCode>();
const cycleIdByNumber = new Map<string, string>();
const cycleNumberById = new Map<string, number>();

function product(key: WorkspaceProductKey) {
  return key === "edir" ? "EDIR" : "EQUB";
}

async function readApi<T>(path: string, cookie: string): Promise<T | null> {
  if (!cookie) return null;
  try {
    const response = await fetch(`${getApiOrigin()}${path}`, {
      headers: { cookie },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    return response.ok ? (await response.json()) as T : null;
  } catch {
    return null;
  }
}

/** The signed-in user's workspaces and their codes, read from the API. */
async function userWorkspaceCodes(cookie: string): Promise<WorkspaceCode[]> {
  const resolution = await readApi<WorkspaceResolution>("/api/platform/workspace-resolution", cookie);
  const codes = workspaceCodesFrom(resolution?.workspaces);
  for (const item of codes) {
    byCode.set(`${item.product}:${item.code.toUpperCase()}`, item);
    byId.set(`${item.product}:${item.workspaceId}`, item);
  }
  return codes;
}

async function findByCode(key: WorkspaceProductKey, code: string, cookie: string) {
  const cacheKey = `${product(key)}:${code.toUpperCase()}`;
  if (!byCode.has(cacheKey)) await userWorkspaceCodes(cookie);
  return byCode.get(cacheKey);
}

async function findById(key: WorkspaceProductKey, workspaceId: string, cookie: string) {
  const cacheKey = `${product(key)}:${workspaceId}`;
  if (!byId.has(cacheKey)) await userWorkspaceCodes(cookie);
  return byId.get(cacheKey);
}

async function loadCycleNumbers(entry: WorkspaceCode, cookie: string) {
  const result = await readApi<{ items: CycleNumber[] }>(
    `/api/equb/tenants/${encodeURIComponent(entry.tenantId)}/workspaces/${encodeURIComponent(entry.workspaceId)}/cycle-numbers`,
    cookie,
  );
  for (const item of result?.items ?? []) {
    cycleIdByNumber.set(`${entry.workspaceId}:${item.cycleNo}`, item.equbCycleId);
    cycleNumberById.set(item.equbCycleId, item.cycleNo);
  }
}

async function cycleIdFor(entry: WorkspaceCode, cycleNo: string, cookie: string) {
  const cacheKey = `${entry.workspaceId}:${cycleNo}`;
  if (!cycleIdByNumber.has(cacheKey)) await loadCycleNumbers(entry, cookie);
  return cycleIdByNumber.get(cacheKey);
}

async function cycleNumberFor(entry: WorkspaceCode, cycleId: string, cookie: string) {
  if (!cycleNumberById.has(cycleId)) await loadCycleNumbers(entry, cookie);
  return cycleNumberById.get(cycleId);
}

async function redirectToShort(request: NextRequest, key: WorkspaceProductKey, entry: WorkspaceCode, rest: string, cookie: string) {
  const url = request.nextUrl.clone();
  url.pathname = shortWorkspacePath(key, entry.code, rest);
  url.searchParams.delete(key);
  const cycle = url.searchParams.get("cycle");
  if (key === "equb" && cycle && isUuid(cycle)) {
    const cycleNo = await cycleNumberFor(entry, cycle, cookie);
    if (cycleNo !== undefined) url.searchParams.set("cycle", String(cycleNo));
  }
  return NextResponse.redirect(url);
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const pageLoad = request.method === "GET" || request.method === "HEAD";
  const cookie = request.headers.get("cookie") ?? "";

  const short = parseShortWorkspacePath(pathname);
  if (short) {
    const entry = await findByCode(short.key, short.code, cookie);
    if (!entry) return NextResponse.next(); // Unknown code: the not-found page.
    const requested = searchParams.get(short.key);
    const cycle = short.key === "equb" ? searchParams.get("cycle") : null;
    if (pageLoad) {
      // A link that names a workspace in the query (e.g. a workspace switcher building on the
      // current path) goes to that workspace's own short URL.
      if (requested) {
        const target = requested === entry.workspaceId ? entry : await findById(short.key, requested, cookie);
        if (target) return redirectToShort(request, short.key, target, short.rest, cookie);
      }
      // A cycle UUID in the address bar becomes its number.
      if (cycle && isUuid(cycle) && (await cycleNumberFor(entry, cycle, cookie)) !== undefined) {
        return redirectToShort(request, short.key, entry, short.rest, cookie);
      }
    }
    const url = request.nextUrl.clone();
    url.pathname = longWorkspacePath(short.key, entry.tenantId, short.rest);
    url.searchParams.set(short.key, entry.workspaceId);
    if (cycle && /^\d+$/.test(cycle)) {
      const cycleId = await cycleIdFor(entry, cycle, cookie);
      // An unknown number opens the EQUB's current cycle rather than an invalid ID.
      if (cycleId) url.searchParams.set("cycle", cycleId);
      else url.searchParams.delete("cycle");
    }
    return NextResponse.rewrite(url);
  }

  const long = parseLongWorkspacePath(pathname);
  if (long && pageLoad) {
    const requested = searchParams.get(long.key);
    if (requested) {
      const entry = await findById(long.key, requested, cookie);
      if (entry && entry.tenantId === long.tenantId) return redirectToShort(request, long.key, entry, long.rest, cookie);
    } else {
      // No workspace named: use it when the user has exactly one there (typically a member).
      const candidates = (await userWorkspaceCodes(cookie)).filter((item) => item.tenantId === long.tenantId && item.product === product(long.key));
      if (candidates.length === 1) return redirectToShort(request, long.key, candidates[0]!, long.rest, cookie);
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/workspace/:path*", "/edir/:path*", "/equb/:path*"],
};
