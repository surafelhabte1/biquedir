import type { Prisma } from "../../generated/client/client.ts";
import { prisma } from "../client/index.ts";
import { setTenantContext } from "../tenant-context/index.ts";
import { setPlatformUserContext } from "../platform-user-context/index.ts";

export type TenantTransaction = Prisma.TransactionClient;

/** Read-only discovery; the caller must supply a server-resolved platform ID. */
/**
 * For the single read that resolves who the caller is. The account table is
 * row-protected, and at this point there is no tenant and no platform user yet,
 * so the policy is satisfied with the auth user id taken from the verified
 * session and nothing else.
 */
export async function withAuthUserTransaction<T>(
  authUserId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(authUserId))
    throw new Error("authUserId must be a valid UUID.");
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await tx.$executeRaw`
      SELECT set_config('app.tenant_id', '', true),
             set_config('app.platform_user_id', '', true),
             set_config('app.auth_user_id', ${authUserId}, true)
    `;
    return work(tx);
  });
}

export async function withPlatformUserDiscoveryTransaction<T>(
  platformUserId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await setPlatformUserContext(tx, platformUserId);
    return work(tx);
  });
}

/** Write transaction for authorized platform-admin operations. */
export async function withPlatformUserTransaction<T>(
  platformUserId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await setPlatformUserContext(tx, platformUserId);
    return work(tx);
  });
}

/** Global push-token access for the trusted notification dispatcher only. */
export async function withPushDispatchTransaction<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT set_config('app.tenant_id', '', true),
             set_config('app.platform_user_id', '', true),
             set_config('app.auth_user_id', '', true),
             set_config('app.push_dispatch', 'true', true)
    `;
    return work(tx);
  });
}

export async function withTenantTransaction<T>(
  tenantId: string,
  work: (tx: TenantTransaction) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await setTenantContext(tx, tenantId);
    return work(tx);
  });
}
