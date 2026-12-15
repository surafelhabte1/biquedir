import type { WorkspaceResolution } from "../../../../packages/contracts/src/platform/workspace-resolution.ts";
import type { WorkspaceAnalytics } from "../../../../packages/contracts/src/platform/workspace-analytics.ts";
import type { ProductCode } from "../../../../packages/contracts/src/platform/product.ts";
import type { SelectedTenantContext, SelectedPlatformContext } from "../../../../packages/contracts/src/platform/selected-context.ts";
import type { EdirMemberFamilyPage, MemberPortalDashboard, MemberPortalProduct } from "../../../../packages/contracts/src/platform/member-portal.ts";
import { cache } from "react";
import { getApiOrigin } from "./api-origin.ts";

export type ContextResult<T> =
  | { kind: "ok"; value: T }
  | { kind: "unauthenticated" }
  | { kind: "denied" }
  | { kind: "unavailable"; reason?: string };

// Server-page requests only. Identity is established by the API, never by UI state.
async function request<T>(path: string, cookie: string, timeoutMs = 30_000, retries = 1): Promise<ContextResult<T>> {
  try {
    const response = await fetch(`${getApiOrigin()}${path}`, {
      headers: { cookie },
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status === 401) return { kind: "unauthenticated" };
    if (response.status === 403 || response.status === 400) return { kind: "denied" };
    if (!response.ok) return { kind: "unavailable", reason: `HTTP_${response.status}` };
    return { kind: "ok", value: (await response.json()) as T };
  } catch (error) {
    if (retries > 0) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      return request<T>(path, cookie, timeoutMs, retries - 1);
    }
    return {
      kind: "unavailable",
      reason: error instanceof Error ? error.message : "Service unavailable",
    };
  }
}

// Reader results are memoized per server request with React cache(), so when the page,
// the shell and child components resolve the same context in one render they share a single
// API call instead of each making its own. The cache is per-request and cleared between
// requests, so data freshness is unchanged (every navigation still refetches).
export const readWorkspaceResolution = cache((cookie: string) =>
  request<WorkspaceResolution>("/api/platform/workspace-resolution", cookie));

export const readCurrentProfile = cache(async (cookie: string): Promise<{ name: string | null; phone: string | null; available: boolean }> => {
  try {
    const response = await fetch(`${getApiOrigin()}/api/platform/profile`, {
      headers: { cookie },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return { name: null, phone: null, available: false };
    const value = await response.json() as { name?: unknown; phone?: unknown };
    return { name: typeof value.name === "string" ? value.name : null, phone: typeof value.phone === "string" ? value.phone : null, available: true };
  } catch {
    return { name: null, phone: null, available: false };
  }
});

export const readTenantContext = cache((cookie: string, tenantId: string, product: "EDIR" | "EQUB", workspaceId?: string, timeoutMs = 30_000) => {
  // Every EDIR/EQUB page frame (ContextLanding) also needs the profile and the
  // workspace list. Start them now, alongside this read and the page's own data,
  // instead of after the page data arrives; the frame reuses these cached results.
  void readCurrentProfile(cookie);
  void readWorkspaceResolution(cookie);
  const query = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : "";
  const path = `/api/platform/context/tenant/${encodeURIComponent(tenantId)}/${product}${query}`;
  return request<SelectedTenantContext>(path, cookie, timeoutMs);
});

export const readPlatformContext = cache((cookie: string) => {
  // The platform page frame needs the profile too; start it alongside this read.
  void readCurrentProfile(cookie);
  return request<SelectedPlatformContext>("/api/platform/context/platform", cookie);
});

export const readMemberPortalDashboard = cache((cookie: string, tenantId: string, product: MemberPortalProduct) =>
  request<MemberPortalDashboard>(`/api/member-portal/${encodeURIComponent(tenantId)}/${product}`, cookie));

export const readMemberPortalFamily = cache((cookie: string, tenantId: string) =>
  request<EdirMemberFamilyPage>(`/api/member-portal/${encodeURIComponent(tenantId)}/EDIR/family`, cookie));

export const readWorkspaceAnalytics = cache((cookie: string, product: ProductCode) =>
  request<WorkspaceAnalytics>(`/api/platform/workspace-analytics/${product.toLowerCase()}`, cookie));

// Reads the cycle creation date used to identify the selected EQUB in the shell.
export const readEqubCyclePeriod = cache(async (cookie: string, tenantId: string, workspaceId: string, cycleId: string): Promise<{ createdAt?: string; lifecycleStatus: string } | null> => {
  const result = await request<{ createdAt?: string; lifecycleStatus: string }>(
    `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycles/${encodeURIComponent(cycleId)}`,
    cookie,
  );
  return result.kind === "ok" ? result.value : null;
});

export const readCurrentEqubCycle = cache(async (cookie: string, tenantId: string, workspaceId: string): Promise<{ equbCycleId: string; lifecycleStatus: string } | null> => {
  const result = await request<{ cycle: { equbCycleId: string; lifecycleStatus: string } | null }>(
    `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/current-cycle`,
    cookie,
  );
  return result.kind === "ok" ? result.value.cycle : null;
});

// Each cycle's permanent number in an EQUB, so cycle links can show ?cycle=2 instead of the UUID.
export const readEqubCycleNumbers = cache(async (cookie: string, tenantId: string, workspaceId: string): Promise<{ equbCycleId: string; cycleNo: number }[]> => {
  const result = await request<{ items: { equbCycleId: string; cycleNo: number }[] }>(
    `/api/equb/tenants/${encodeURIComponent(tenantId)}/workspaces/${encodeURIComponent(workspaceId)}/cycle-numbers`,
    cookie,
  );
  return result.kind === "ok" ? result.value.items : [];
});

export function productPath(tenantId: string, product: "EDIR" | "EQUB") {
  return `/workspace/${encodeURIComponent(tenantId)}/${product.toLowerCase()}`;
}

export function workspaceContextPath(workspace: { tenantId: string; product: "EDIR" | "EQUB"; workspaceId: string }) {
  if (!workspace.workspaceId) return productPath(workspace.tenantId, workspace.product);
  const key = workspace.product === "EDIR" ? "edir" : "equb";
  return `${productPath(workspace.tenantId, workspace.product)}?${key}=${encodeURIComponent(workspace.workspaceId)}`;
}

// Product-first workspace landing (tenant list), shown before a tenant is selected.
export function workspaceLandingPath(product: ProductCode) {
  return `/workspaces/${product.toLowerCase()}`;
}

// EQUB is the higher-operation workspace, so it leads when both are available.
const PRODUCT_ORDER: ProductCode[] = ["EQUB", "EDIR"];

export function availableProductTypes(resolution: WorkspaceResolution): ProductCode[] {
  const set = new Set<ProductCode>();
  if (resolution.workspaces?.length) {
    for (const workspace of resolution.workspaces) set.add(workspace.product);
  } else {
    for (const tenant of resolution.tenants) for (const product of tenant.products) set.add(product);
  }
  return PRODUCT_ORDER.filter(product => set.has(product));
}

export function tenantsForProduct(resolution: WorkspaceResolution, product: ProductCode) {
  return resolution.tenants.filter(tenant => tenant.products.includes(product));
}

export function otherProduct(product: ProductCode): ProductCode {
  return product === "EQUB" ? "EDIR" : "EQUB";
}

// A direct switch to the other workspace, shown only when the user has both types.
export function workspaceSwitchTarget(resolution: WorkspaceResolution, currentProduct: ProductCode): { label: string; href: string } | undefined {
  const products = availableProductTypes(resolution);
  const other = otherProduct(currentProduct);
  if (!products.includes(other)) return undefined;
  return { label: `Switch to ${other}`, href: workspaceLandingPath(other) };
}

export function hasContextChoice(resolution: WorkspaceResolution): boolean {
  const count = resolution.workspaces?.length
    ?? resolution.tenants.reduce((total, tenant) => total + tenant.products.length, 0);
  return Number(resolution.platformAvailable) + count > 1;
}

// Presentation only: the authorized discovery response still determines destinations.
export function destinationSwitchLabel(resolution: WorkspaceResolution): string {
  if (resolution.platformAvailable) return "Switch destination";
  if (resolution.tenants.length > 1) {
    const products = new Set(resolution.tenants.flatMap(tenant => tenant.products));
    return products.size > 1 ? "Switch organization or product" : "Switch organization";
  }
  return "Switch product";
}

// Navigation only; landing pages independently reauthorize the selected context.
// Platform administrators always enter Platform Administration after sign-in,
// even when they also retain access to tenant workspaces.
export function automaticDestination(resolution: WorkspaceResolution): string | null {
  // Platform administrators always enter Platform Administration after sign-in.
  if (resolution.platformAvailable) return "/platform";
  // A user who has BOTH EDIR and EQUB chooses which product to enter — EDIR and EQUB are
  // distinct workspaces, so the product chooser is shown instead of auto-opening one.
  if (availableProductTypes(resolution).length > 1) return null;
  // Single-product users (even with several organizations) land directly in their newest
  // organization — no tenant list. `tenants` is ordered newest-created first, so [0] is the most
  // recent org; the workspace page then auto-opens the current cycle (officer) or member overview.
  const tenant = resolution.tenants[0];
  if (!tenant) return null; // NO_ACCESS
  const product = PRODUCT_ORDER.find((p) => tenant.products.includes(p)) ?? tenant.products[0];
  return product ? productPath(tenant.tenantId, product) : null;
}

// In-shell "switch organization" page — keeps the workspace sidebar/header, reached from the
// profile menu. Mirrors how cycle history is a view inside the workspace shell.
export function organizationsPath(tenantId: string, product: "EDIR" | "EQUB") {
  return `${productPath(tenantId, product)}/organizations`;
}
