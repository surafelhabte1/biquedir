import { prisma, withAuthUserTransaction, withPlatformUserDiscoveryTransaction, withTenantTransaction } from "@biquedir/database";
import type { WorkspaceResolution } from "@biquedir/contracts/platform";
import { hasPlatformEntryAuthority } from "../authorization/index.ts";
import { authorizedProductWorkspaces, isSubscriptionLapsed } from "../selected-context/authorized-workspaces.ts";

/** Tenant roles that grant administrative (non-member) access within a tenant. */
// The secretary is the technical officer; there is no separate administrator role.
const ADMIN_ROLE_CODES = new Set(["CHAIRPERSON", "SECRETARY", "COLLECTOR"]);

/** Internal input is a verified session's AuthUser ID, never a browser identity. */
export async function resolveWorkspaceContexts(authUserId: string, now = new Date()): Promise<WorkspaceResolution> {
  const none: WorkspaceResolution = { state: "NO_ACCESS", platformAvailable: false, tenants: [], workspaces: [] };
  const user = await withAuthUserTransaction(authUserId, (tx) =>
    tx.platformUserAccount.findUnique({ where: { authUserId },
      select: { userId: true, accountStatus: true } }));
  if (!user || user.accountStatus !== "ACTIVE") return none;
  const [accesses, roleRows] = await withPlatformUserDiscoveryTransaction(user.userId, async tx => [
    await tx.platformTenantAccess.findMany({
      where: { userId: user.userId, accessStatus: "ACTIVE", effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }], tenantRef: { lifecycleStatus: "ACTIVE" } },
      select: { tenantAccessId: true, tenantId: true, tenantRef: { select: { name: true } } },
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
  // This runs on every sign-in and on every context resolution. Checking each
  // membership one after another meant three round trips per organization, each
  // opening its own transaction, so a member of five organizations paid fifteen
  // sequential queries. The work per membership is independent, so it is done
  // together instead; the order of the result is restored afterwards.
  const checks = await Promise.all(accesses.map(async (access) => {
    const context = { authUserId, userId: user.userId, tenantAccessId: access.tenantAccessId,
      tenantId: access.tenantId };
    const [edir, equb] = await Promise.all([
      authorizedProductWorkspaces(context, "EDIR", "EDIR_WORKSPACE_ACCESS", now),
      authorizedProductWorkspaces(context, "EQUB", "EQUB_WORKSPACE_ACCESS", now),
    ]);
    const products: ("EDIR" | "EQUB")[] = [];
    if (edir.length) products.push("EDIR");
    if (equb.length) products.push("EQUB");
    const workspaces: WorkspaceResolution["workspaces"] = [
      ...edir.map(workspace => ({
        tenantId: access.tenantId,
        tenantName: access.tenantRef.name,
        product: "EDIR" as const,
        workspaceId: workspace.workspaceId,
        workspaceName: workspace.name,
        role: workspace.role,
        audience: workspace.audience,
      })),
      ...equb.map(workspace => ({
        tenantId: access.tenantId,
        tenantName: access.tenantRef.name,
        product: "EQUB" as const,
        workspaceId: workspace.workspaceId,
        workspaceName: workspace.name,
        role: workspace.role,
        audience: workspace.audience,
      })),
    ];
    if (!products.length) {
      const [inactiveEdirMembership, memberships] = await withTenantTransaction(access.tenantId, async tx => [
        await tx.edirMembership.findFirst({
          where: { tenantId: access.tenantId, userId: user.userId, currentStatus: "INACTIVE" },
          select: { edirMembershipId: true },
        }),
        await tx.edirMembership.findMany({
          where: { tenantId: access.tenantId, userId: user.userId, currentStatus: "ACTIVE", edirWorkspaceRef: { status: "SUSPENDED" } },
          select: { edirWorkspaceRef: { select: { status: true, profileJson: true } } },
        }),
      ] as const);
      // Explain the lockout instead of a bare "no access" when the user's EDIR lapsed.
      const lapsedEdirSubscription = memberships.some(({ edirWorkspaceRef }) => isSubscriptionLapsed(edirWorkspaceRef));
      return inactiveEdirMembership || lapsedEdirSubscription
        ? { access, products, workspaces: [], inactiveEdirMembership: !!inactiveEdirMembership, lapsedEdirSubscription }
        : undefined;
    }
    // Recheck lifecycle before returning; discovery never grants durable authority.
    const active = await withTenantTransaction(access.tenantId, tx => tx.platformTenant.findFirst({
      where: { tenantId: access.tenantId, lifecycleStatus: "ACTIVE" }, select: { tenantId: true } }));
    return active ? { access, products, workspaces } : undefined;
  }));

  const tenants: WorkspaceResolution["tenants"] = [];
  const workspaces: WorkspaceResolution["workspaces"] = [];
  let inactiveEdirMembership = false;
  let lapsedEdirSubscription = false;
  for (const checked of checks) {
    if (!checked) continue;
    inactiveEdirMembership ||= checked.inactiveEdirMembership === true;
    lapsedEdirSubscription ||= checked.lapsedEdirSubscription === true;
    const { access, products } = checked;
    if (!products.length) continue;
    for (const workspace of checked.workspaces) {
      if (!workspaces.some(existing => existing.tenantId === workspace.tenantId
        && existing.product === workspace.product && existing.workspaceId === workspace.workspaceId)) {
        workspaces.push(workspace);
      }
    }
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
    workspaces,
    ...(state === "NO_ACCESS" && lapsedEdirSubscription ? { accessReason: "EDIR_SUBSCRIPTION_LAPSED" as const }
      : state === "NO_ACCESS" && inactiveEdirMembership ? { accessReason: "EDIR_MEMBERSHIP_INACTIVE" as const } : {}),
  };
}
