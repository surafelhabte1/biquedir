import type { ProductCode } from "./product.ts";

export interface SelectedTenantContext {
  tenantId: string;
  tenantName: string;
  product: ProductCode;
  audience: "ADMIN" | "MEMBER";
  role: string;
  userId: string;
  workspaceId?: string;
  workspaceName?: string;
  workspaces: { workspaceId: string; name: string; audience: "ADMIN" | "MEMBER"; status: string; role: string }[];
}

export interface SelectedPlatformContext {
  context: "PLATFORM";
}
