import type { ProductCode } from "./product.ts";

export interface SelectedTenantContext {
  tenantId: string;
  tenantName: string;
  product: ProductCode;
  audience: "ADMIN" | "MEMBER";
  workspaceId?: string;
  workspaceName?: string;
  workspaces: { workspaceId: string; name: string; audience: "ADMIN" | "MEMBER"; status: string }[];
}

export interface SelectedPlatformContext {
  context: "PLATFORM";
}
