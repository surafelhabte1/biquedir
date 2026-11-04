import type { WorkspaceResolution } from "../../../../packages/contracts/src/platform/workspace-resolution.ts";
import type { SelectedTenantContext, SelectedPlatformContext } from "../../../../packages/contracts/src/platform/selected-context.ts";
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

export function readWorkspaceResolution(cookie: string) {
  return request<WorkspaceResolution>("/api/platform/workspace-resolution", cookie);
}

export function readTenantContext(cookie: string, tenantId: string, product: "EDIR" | "EQUB", timeoutMs = 30_000) {
  const path = `/api/platform/context/tenant/${encodeURIComponent(tenantId)}/${product}`;
  return request<SelectedTenantContext>(path, cookie, timeoutMs);
}

export function readPlatformContext(cookie: string) {
  return request<SelectedPlatformContext>("/api/platform/context/platform", cookie);
}

export function productPath(tenantId: string, product: "EDIR" | "EQUB") {
  return `/workspace/${encodeURIComponent(tenantId)}/${product.toLowerCase()}`;
}

export function hasContextChoice(resolution: WorkspaceResolution): boolean {
  return Number(resolution.platformAvailable) + resolution.tenants.reduce((count, tenant) => count + tenant.products.length, 0) > 1;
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
export function automaticDestination(resolution: WorkspaceResolution): string | null {
  if (resolution.state === "PLATFORM_ONLY") return "/platform";
  if (resolution.state === "SINGLE_TENANT_SINGLE_PRODUCT") {
    const tenant = resolution.tenants[0];
    if (!tenant || tenant.products.length !== 1) throw new Error("Invalid context response.");
    return productPath(tenant.tenantId, tenant.products[0]);
  }
  return null;
}
