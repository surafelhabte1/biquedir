import { prisma, withAuthUserTransaction, withPlatformUserDiscoveryTransaction, withTenantTransaction } from "@biquedir/database";
import type { WorkspaceResolution } from "@biquedir/contracts/platform";
import { hasPlatformEntryAuthority } from "../authorization/index.ts";
import { authorizedProductWorkspaces } from "../selected-context/authorized-workspaces.ts";

/** Tenant roles that grant administrative (non-member) access within a tenant. */
// The secretary is the technical officer; there is no separate administrator role.
const ADMIN_ROLE_CODES = new Set(["CHAIRPERSON", "SECRETARY", "COLLECTOR"]);

/** Internal input is a verified session's AuthUser ID, never a browser identity. */
export async function resolveWorkspaceContexts(authUserId: string, now = new Date()): Promise<WorkspaceResolution> {
  const none: WorkspaceResolution = { state: "NO_ACCESS", platformAvailable: false, tenants: [] };
  const user = await withAuthUserTransaction(authUserId, (tx) =>
    tx.platformUserAccount.findUnique({ where: { authUserId },
      select: { userId: true, accountStatus: true } }));
  if (!user || user.accountStatus !== "ACTIVE") return none;
  const [accesses, roleRows] = await withPlatformUserDiscoveryTransaction(user.userId, async tx => [
    await tx.platformTenantAccess.findMany({
      where: { userId: user.userId, accessStatus: "ACTIVE", effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }], tenantRef: { lifecycleStatus: "ACTIVE" } },
      select: { tenantAccessId: true, tenantId: true, tenantRef: { select: { name: true, createdAt: true } } },
      // Newest-created organization first, so the post-login landing opens the most recent org.
      orderBy: [{ tenantRef: { createdAt: "desc" } }, { tenantAccessId: "asc" }],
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
  // This runs on every sign-in and on every context resolution. Checking each
  // membership one after another meant three round trips per organization, each
  // opening its own transaction, so a member of five organizations paid fifteen
  // sequential queries. The work per membership is independent, so it is done
  // together instead; the order of the result is restored afterwards.
  const checks = await Promise.all(accesses.map(async (access) => {
    const context = { authUserId, userId: user.userId, tenantAccessId: access.tenantAccessId,
      tenantId: access.tenantId };
    // One transaction per access instead of three. Both product checks and the lifecycle/
    // inactive-membership recheck share it (each runs under the same tenant RLS scope), so a
    // membership in N organizations costs N connections, not 3N. The two product checks run
    // sequentially because a single interactive transaction holds one connection; the per-
    // access transactions still run in parallel across organizations via Promise.all.
    return withTenantTransaction(access.tenantId, async (tx) => {
      const edir = await authorizedProductWorkspaces(context, "EDIR", "EDIR_WORKSPACE_ACCESS", now, tx);
      const equb = await authorizedProductWorkspaces(context, "EQUB", "EQUB_WORKSPACE_ACCESS", now, tx);
      const products: ("EDIR" | "EQUB")[] = [];
      if (edir.length) products.push("EDIR");
      if (equb.length) products.push("EQUB");
      if (!products.length) {
        const inactiveEdirMembership = await tx.edirMembership.findFirst({
          where: { tenantId: access.tenantId, userId: user.userId, currentStatus: "INACTIVE" },
          select: { edirMembershipId: true },
        });
        return inactiveEdirMembership ? { access, products, inactiveEdirMembership: true } : undefined;
      }
      // Recheck lifecycle before returning; discovery never grants durable authority.
      const active = await tx.platformTenant.findFirst({
        where: { tenantId: access.tenantId, lifecycleStatus: "ACTIVE" }, select: { tenantId: true } });
      return active ? { access, products } : undefined;
    });
  }));

  const tenants: WorkspaceResolution["tenants"] = [];
  let inactiveEdirMembership = false;
  for (const checked of checks) {
    if (!checked) continue;
    inactiveEdirMembership ||= checked.inactiveEdirMembership === true;
    const { access, products } = checked;
    if (!products.length) continue;
    const existing = tenants.find(tenant => tenant.tenantId === access.tenantId);
    if (existing) existing.products = [...new Set([...existing.products, ...products])];
    else {
      const codes = rolesByTenant.get(access.tenantId) ?? [];
      const adminCode = codes.find(code => ADMIN_ROLE_CODES.has(code));
      tenants.push({ tenantId: access.tenantId, name: access.tenantRef.name, products,
        role: adminCode ?? codes[0] ?? null, isAdmin: Boolean(adminCode) });
    }
  }
  const platformAvailable = await hasPlatformEntryAuthority(user.userId, now);
  const state = platformAvailable && tenants.length ? "MIXED_PLATFORM_AND_TENANT"
    : platformAvailable ? "PLATFORM_ONLY" : tenants.length > 1 ? "MULTIPLE_TENANTS"
    : tenants.length === 1 ? (tenants[0]!.products.length > 1 ? "SINGLE_TENANT_MULTIPLE_PRODUCTS" : "SINGLE_TENANT_SINGLE_PRODUCT")
    : "NO_ACCESS";
  return {
    state,
    platformAvailable,
    tenants,
    ...(state === "NO_ACCESS" && inactiveEdirMembership ? { accessReason: "EDIR_MEMBERSHIP_INACTIVE" as const } : {}),
  };
}
