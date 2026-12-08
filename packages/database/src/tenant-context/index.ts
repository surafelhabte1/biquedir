import type { Prisma } from "../../generated/client/client.ts";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function assertTenantId(tenantId: string): string {
  if (!UUID_PATTERN.test(tenantId)) {
    throw new Error("tenantId must be a valid UUID.");
  }

  return tenantId;
}

export async function setTenantContext(
  tx: Prisma.TransactionClient,
  tenantId: string,
): Promise<void> {
  const validatedTenantId = assertTenantId(tenantId);

  await tx.$executeRaw`
    SELECT set_config('app.tenant_id', ${validatedTenantId}, true),
           set_config('app.platform_user_id', '', true),
           set_config('app.auth_user_id', '', true)
  `;
}

// Auth-user ids come from Better Auth and are UUID-shaped but not guaranteed to be
// a strict RFC-4122 v4, so they use a looser check than assertTenantId.
const AUTH_USER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Establish the auth-user RLS context only, clearing any tenant/platform-user scope.
 * Used as the first step of a single request transaction: it lets the caller resolve
 * the platform account by its auth link before any tenant scope is trusted, exactly
 * as the previous separate auth-user transaction did.
 */
export async function setAuthUserContext(
  tx: Prisma.TransactionClient,
  authUserId: string,
): Promise<void> {
  if (!AUTH_USER_ID_PATTERN.test(authUserId)) {
    throw new Error("authUserId must be a valid UUID.");
  }
  await tx.$executeRaw`
    SELECT set_config('app.auth_user_id', ${authUserId}, true),
           set_config('app.tenant_id', '', true),
           set_config('app.platform_user_id', '', true)
  `;
}

/**
 * Promote an already-authenticated request to its tenant scope, once the platform
 * user has been resolved. Keeps the auth-user context in place and adds the tenant
 * and platform-user ids, so tenant-scoped reads and the platform-user discovery
 * reads are both satisfied within the same transaction.
 */
export async function setResolvedTenantContext(
  tx: Prisma.TransactionClient,
  tenantId: string,
  platformUserId: string,
): Promise<void> {
  const validatedTenantId = assertTenantId(tenantId);
  const validatedPlatformUserId = assertTenantId(platformUserId);
  await tx.$executeRaw`
    SELECT set_config('app.tenant_id', ${validatedTenantId}, true),
           set_config('app.platform_user_id', ${validatedPlatformUserId}, true)
  `;
}
