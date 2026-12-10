import type { ProductCode } from "../../../../packages/contracts/src/platform/product";
import type { WorkspaceResolution } from "../../../../packages/contracts/src/platform/workspace-resolution";

export type WorkspaceSelection = {
  tenantId: string;
  tenantName: string;
  workspaceId?: string;
  workspaceName: string;
  product: ProductCode;
  role: string;
  audience: "ADMIN" | "MEMBER";
};

const PRODUCT_ORDER: ProductCode[] = ["EQUB", "EDIR"];

function tenantSelection(
  tenant: WorkspaceResolution["tenants"][number],
  product: ProductCode,
): WorkspaceSelection {
  return {
    tenantId: tenant.tenantId,
    tenantName: tenant.name,
    workspaceName: tenant.name,
    product,
    role: tenant.role ?? "MEMBER",
    audience: tenant.isAdmin ? "ADMIN" : "MEMBER",
  };
}

function workspaceSelection(
  workspace: WorkspaceResolution["workspaces"][number],
): WorkspaceSelection {
  return {
    tenantId: workspace.tenantId,
    tenantName: workspace.tenantName,
    workspaceId: workspace.workspaceId,
    workspaceName: workspace.workspaceName,
    product: workspace.product,
    role: workspace.role,
    audience: workspace.audience,
  };
}

export function availableProducts(
  resolution: WorkspaceResolution,
): ProductCode[] {
  const products = new Set<ProductCode>();
  if (resolution.workspaces.length) {
    for (const workspace of resolution.workspaces) {
      products.add(workspace.product);
    }
  } else {
    for (const tenant of resolution.tenants) {
      for (const product of tenant.products) products.add(product);
    }
  }
  return PRODUCT_ORDER.filter((product) => products.has(product));
}

export function audienceForEqubWorkspace(
  resolution: WorkspaceResolution,
  tenantId: string | undefined,
  workspaceId?: string,
): "ADMIN" | "MEMBER" | undefined {
  const workspace = resolution.workspaces.find(
    (item) =>
      item.tenantId === tenantId &&
      item.product === "EQUB" &&
      (!workspaceId || item.workspaceId === workspaceId),
  );
  if (workspace) return workspace.audience;

  const tenant = resolution.tenants.find(
    (item) => item.tenantId === tenantId && item.products.includes("EQUB"),
  );
  if (!tenant) return undefined;
  return tenant.isAdmin ? "ADMIN" : "MEMBER";
}

export function workspaceOptions(
  resolution: WorkspaceResolution,
  product: ProductCode,
): WorkspaceSelection[] {
  const workspaces = resolution.workspaces.filter(
    (workspace) => workspace.product === product,
  );
  if (workspaces.length) return workspaces.map(workspaceSelection);

  return resolution.tenants
    .filter((tenant) => tenant.products.includes(product))
    .map((tenant) => tenantSelection(tenant, product));
}

export function newestWorkspaceForProduct(
  resolution: WorkspaceResolution,
  product: ProductCode,
): WorkspaceSelection | undefined {
  const tenant = resolution.tenants.find((item) =>
    item.products.includes(product),
  );
  if (!tenant) return workspaceOptions(resolution, product)[0];

  const workspace = resolution.workspaces.find(
    (item) => item.tenantId === tenant.tenantId && item.product === product,
  );
  return workspace
    ? workspaceSelection(workspace)
    : tenantSelection(tenant, product);
}
