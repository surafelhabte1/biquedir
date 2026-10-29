import type { ProductCode } from "./product.ts";

export interface SelectedTenantContext {
  tenantId: string;
  tenantName: string;
  product: ProductCode;
}

export interface SelectedPlatformContext {
  context: "PLATFORM";
}
