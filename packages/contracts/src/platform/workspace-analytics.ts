import type { ProductCode } from "./product.ts";

export interface WorkspaceTenantAnalytics {
  tenantId: string;
  name: string;
  memberCount: number;
  totalContributions: string;
  currency: string;
  activeCycles?: number;
}

export interface WorkspaceAnalytics {
  product: ProductCode;
  tenants: WorkspaceTenantAnalytics[];
}
