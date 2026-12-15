import type { ProductCode } from "./product.ts";

export type WorkspaceResolutionState =
  | "NO_ACCESS" | "PLATFORM_ONLY" | "SINGLE_TENANT_SINGLE_PRODUCT"
  | "SINGLE_TENANT_MULTIPLE_PRODUCTS" | "MULTIPLE_TENANTS" | "MIXED_PLATFORM_AND_TENANT";

export interface WorkspaceResolution {
  state: WorkspaceResolutionState;
  platformAvailable: boolean;
  tenants: {
    tenantId: string;
    name: string;
    products: ProductCode[];
    role: string | null;
    isAdmin: boolean;
    createdAt?: string;
    /** Count of EQUB cycles in workspaces this user can access. */
    equbCount?: number;
  }[];
  workspaces: {
    tenantId: string;
    tenantName: string;
    product: ProductCode;
    workspaceId: string;
    workspaceName: string;
    /** Short public code (ED_0037, EQ-0001), used in page URLs. */
    organizationCode?: string;
    role: string;
    audience: "ADMIN" | "MEMBER";
  }[];
  accessReason?: "EDIR_MEMBERSHIP_INACTIVE" | "EDIR_SUBSCRIPTION_LAPSED";
}
