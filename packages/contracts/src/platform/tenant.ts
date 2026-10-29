import type { TenantId } from "../shared/index.ts";

export interface TenantReference {
  id: TenantId;
  name: string;
}