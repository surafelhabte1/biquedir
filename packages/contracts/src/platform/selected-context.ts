import type { ProductCode } from "./product.ts";
import type { MembershipRole } from "../edir/index.ts";

export interface SelectedTenantContext {
  tenantId: string;
  tenantName: string;
  userId: string;
  product: ProductCode;
  audience: "ADMIN" | "MEMBER";
  role: string;
  membershipRole?: MembershipRole;
  workspaceId?: string;
  workspaceName?: string;
  workspaces: { workspaceId: string; name: string; audience: "ADMIN" | "MEMBER"; status: string; role: string; membershipRole?: MembershipRole }[];
}

export interface SelectedPlatformContext {
  context: "PLATFORM";
}
