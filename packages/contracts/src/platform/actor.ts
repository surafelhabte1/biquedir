import type {
  PersonId,
  TenantAccessId,
  TenantId,
  UserAccountId,
} from "../shared/index.ts";

export interface AuthenticatedActor {
  userAccountId: UserAccountId;
  tenantId: TenantId;
  tenantAccessId: TenantAccessId;
  personId?: PersonId;
}