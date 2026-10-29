import { prisma, withTenantTransaction } from "@biquedir/database";
import type { SelectedTenantContext, SelectedPlatformContext, ProductCode } from "@biquedir/contracts";
import { resolveAuthenticatedTenantContext } from "../tenant-context/index.ts";
import { authorizeTenantOperation, hasPlatformEntryAuthority } from "../authorization/index.ts";
import { AuthorizationDeniedError } from "../permissions/index.ts";

/** Requested context is untrusted input; discovery results are never consulted. */
export async function authorizeSelectedTenantContext(
  authUserId: string,
  tenantId: string,
  product: ProductCode,
  now: Date = new Date(),
): Promise<SelectedTenantContext> {
  const tenant = await resolveAuthenticatedTenantContext(authUserId, tenantId, now);
  await authorizeTenantOperation(tenant, {
    permissionCode: `${product}_WORKSPACE_ACCESS`,
    productCode: product,
    domainScope: product,
  }, now);
  return withTenantTransaction(tenant.tenantId, async (tx) => {
    const metadata = await tx.platformTenant.findFirst({
      where: { tenantId: tenant.tenantId, lifecycleStatus: "ACTIVE" },
      select: { tenantId: true, name: true },
    });
    if (!metadata) throw new AuthorizationDeniedError();
    return { tenantId: metadata.tenantId, tenantName: metadata.name, product };
  });
}

export async function authorizeSelectedPlatformContext(
  authUserId: string,
  now: Date = new Date(),
): Promise<SelectedPlatformContext> {
  const user = await prisma.platformUserAccount.findUnique({
    where: { authUserId },
    select: { userId: true, accountStatus: true },
  });
  if (!user || user.accountStatus !== "ACTIVE" || !(await hasPlatformEntryAuthority(user.userId, now))) {
    throw new AuthorizationDeniedError();
  }
  return { context: "PLATFORM" };
}
