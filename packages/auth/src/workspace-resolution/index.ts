import { prisma, withPlatformUserDiscoveryTransaction, withTenantTransaction } from "@biquedir/database";
import type { WorkspaceResolution } from "@biquedir/contracts/platform";
import { authorizeTenantOperation, hasPlatformEntryAuthority } from "../authorization/index.ts";
import { AuthorizationDeniedError } from "../permissions/index.ts";

/** Tenant roles that grant administrative (non-member) access within a tenant. */
const ADMIN_ROLE_CODES = new Set(["TENANT_ADMIN", "CHAIRPERSON", "SECRETARY", "COLLECTOR"]);

/** Internal input is a verified session's AuthUser ID, never a browser identity. */
export async function resolveWorkspaceContexts(authUserId: string, now = new Date()): Promise<WorkspaceResolution> {
  const none: WorkspaceResolution = { state: "NO_ACCESS", platformAvailable: false, tenants: [] };
  const user = await prisma.platformUserAccount.findUnique({ where: { authUserId },
    select: { userId: true, accountStatus: true } });
  if (!user || user.accountStatus !== "ACTIVE") return none;
  const [accesses, roleRows] = await withPlatformUserDiscoveryTransaction(user.userId, async tx => [
    await tx.platformTenantAccess.findMany({
      where: { userId: user.userId, accessStatus: "ACTIVE", effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }], tenantRef: { lifecycleStatus: "ACTIVE" } },
      select: { tenantAccessId: true, tenantId: true, personId: true, tenantRef: { select: { name: true } } },
      orderBy: [{ tenantId: "asc" }, { tenantAccessId: "asc" }],
    }),
    await tx.platformRoleAssignment.findMany({
      where: { userId: user.userId, tenantId: { not: null }, effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }] },
      select: { tenantId: true, roleRef: { select: { roleCode: true } } },
    }),
  ] as const);
  const rolesByTenant = new Map<string, string[]>();
  for (const row of roleRows) {
    if (!row.tenantId) continue;
    const codes = rolesByTenant.get(row.tenantId) ?? [];
    codes.push(row.roleRef.roleCode.toUpperCase());
    rolesByTenant.set(row.tenantId, codes);
  }
  const tenants: WorkspaceResolution["tenants"] = [];
  for (const access of accesses) {
    const context = { authUserId, userId: user.userId, tenantAccessId: access.tenantAccessId,
      tenantId: access.tenantId, personId: access.personId };
    const products: ("EDIR" | "EQUB")[] = [];
    for (const product of ["EDIR", "EQUB"] as const) {
      try {
        await authorizeTenantOperation(context, {
          permissionCode: `${product}_WORKSPACE_ACCESS`, productCode: product, domainScope: product,
        }, now);
        products.push(product);
      } catch (error) {
        if (!(error instanceof AuthorizationDeniedError)) throw error;
      }
    }
    if (products.length) {
      // Recheck lifecycle before returning; discovery never grants durable authority.
      const active = await withTenantTransaction(access.tenantId, tx => tx.platformTenant.findFirst({
        where: { tenantId: access.tenantId, lifecycleStatus: "ACTIVE" }, select: { tenantId: true } }));
      if (active) {
        const existing = tenants.find(tenant => tenant.tenantId === access.tenantId);
        if (existing) existing.products = [...new Set([...existing.products, ...products])];
        else {
          const codes = rolesByTenant.get(access.tenantId) ?? [];
          const adminCode = codes.find(code => ADMIN_ROLE_CODES.has(code));
          tenants.push({ tenantId: access.tenantId, name: access.tenantRef.name, products,
            role: adminCode ?? codes[0] ?? null, isAdmin: Boolean(adminCode) });
        }
      }
    }
  }
  const platformAvailable = await hasPlatformEntryAuthority(user.userId, now);
  const state = platformAvailable && tenants.length ? "MIXED_PLATFORM_AND_TENANT"
    : platformAvailable ? "PLATFORM_ONLY" : tenants.length > 1 ? "MULTIPLE_TENANTS"
    : tenants.length === 1 ? (tenants[0]!.products.length > 1 ? "SINGLE_TENANT_MULTIPLE_PRODUCTS" : "SINGLE_TENANT_SINGLE_PRODUCT")
    : "NO_ACCESS";
  return { state, platformAvailable, tenants };
}
