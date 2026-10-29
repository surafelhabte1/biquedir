import type { Prisma } from "../../generated/client/client.ts";
import { prisma } from "../client/index.ts";
import { setTenantContext } from "../tenant-context/index.ts";
import { setPlatformUserDiscoveryContext } from "../platform-user-context/index.ts";

export type TenantTransaction = Prisma.TransactionClient;

/** Read-only discovery; the caller must supply a server-resolved platform ID. */
export async function withPlatformUserDiscoveryTransaction<T>(
  platformUserId: string,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SET TRANSACTION READ ONLY`;
    await setPlatformUserDiscoveryContext(tx, platformUserId);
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
