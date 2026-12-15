// Short workspace URLs.
//
// Pages live under /workspace/{tenantId}/{edir|equb}/...?edir|equb={workspaceId}. Users see the
// short form /{edir|equb}/{organizationCode}/... instead, and EQUB pages show the cycle's number
// (?cycle=2) instead of its UUID. src/proxy.ts maps the short form back to the long one for the
// pages, and redirects old long links to the short form. These helpers are pure so both the
// proxy and the shell can use them.

export type WorkspaceProductKey = "edir" | "equb";

export type WorkspaceCode = {
  tenantId: string;
  product: "EDIR" | "EQUB";
  workspaceId: string;
  code: string;
};

/** An EQUB cycle's permanent number within its EQUB (1, 2, 3, ...). */
export type CycleNumber = { equbCycleId: string; cycleNo: number };

export type CurrentWorkspace = {
  tenantId: string;
  product: "EDIR" | "EQUB";
  workspaceId?: string;
  /** EQUB only: the cycle numbers of this workspace, so cycle links can show the number. */
  cycles?: readonly CycleNumber[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return UUID.test(value);
}

const LONG_PATH = /^\/workspace\/([^/?#]+)\/(edir|equb)(\/[^?#]*)?$/;
const SHORT_PATH = /^\/(edir|equb)\/([^/?#]+)(\/[^?#]*)?$/;

export function parseLongWorkspacePath(pathname: string) {
  const match = LONG_PATH.exec(pathname);
  if (!match) return null;
  return { tenantId: decodeURIComponent(match[1]!), key: match[2] as WorkspaceProductKey, rest: match[3] && match[3] !== "/" ? match[3] : "" };
}

export function parseShortWorkspacePath(pathname: string) {
  const match = SHORT_PATH.exec(pathname);
  if (!match) return null;
  return { key: match[1] as WorkspaceProductKey, code: decodeURIComponent(match[2]!), rest: match[3] && match[3] !== "/" ? match[3] : "" };
}

export function shortWorkspacePath(key: WorkspaceProductKey, code: string, rest = "") {
  return `/${key}/${encodeURIComponent(code)}${rest}`;
}

export function longWorkspacePath(key: WorkspaceProductKey, tenantId: string, rest = "") {
  return `/workspace/${encodeURIComponent(tenantId)}/${key}${rest}`;
}

function withQuery(path: string, query: URLSearchParams) {
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

/**
 * Turns a long workspace link into its short form when the workspace's code is known.
 * A link without ?edir=/?equb= uses `current` (the page's own workspace) when it is in the
 * same organization account and product, or the only workspace the user has there.
 * Anything else is returned unchanged; the proxy still redirects it.
 */
export function toShortWorkspaceHref(href: string, codes: readonly WorkspaceCode[], current?: CurrentWorkspace) {
  const [pathAndQuery, hash] = href.split("#", 2) as [string, string | undefined];
  const [pathname, search = ""] = pathAndQuery.split("?", 2) as [string, string | undefined];
  const long = parseLongWorkspacePath(pathname);
  if (!long) return href;
  const product = long.key === "edir" ? "EDIR" : "EQUB";
  const query = new URLSearchParams(search);
  const requested = query.get(long.key);
  let entry: WorkspaceCode | undefined;
  if (requested) {
    entry = codes.find((item) => item.workspaceId === requested && item.product === product);
  } else if (current?.workspaceId && current.tenantId === long.tenantId && current.product === product) {
    entry = codes.find((item) => item.workspaceId === current.workspaceId && item.product === product);
  } else {
    const candidates = codes.filter((item) => item.tenantId === long.tenantId && item.product === product);
    if (candidates.length === 1) entry = candidates[0];
  }
  if (!entry || entry.tenantId !== long.tenantId) return href;
  query.delete(long.key);
  // EQUB cycle: the number instead of the UUID, when this is the page's own EQUB.
  const cycle = query.get("cycle");
  if (long.key === "equb" && cycle && isUuid(cycle) && current?.workspaceId === entry.workspaceId) {
    const numbered = current.cycles?.find((item) => item.equbCycleId === cycle);
    if (numbered) query.set("cycle", String(numbered.cycleNo));
  }
  const short = withQuery(shortWorkspacePath(long.key, entry.code, long.rest), query);
  return hash === undefined ? short : `${short}#${hash}`;
}

export function workspaceCodesFrom(workspaces: readonly { tenantId: string; product: "EDIR" | "EQUB"; workspaceId: string; organizationCode?: string }[] | undefined): WorkspaceCode[] {
  return (workspaces ?? []).flatMap((workspace) => workspace.organizationCode
    ? [{ tenantId: workspace.tenantId, product: workspace.product, workspaceId: workspace.workspaceId, code: workspace.organizationCode }]
    : []);
}
