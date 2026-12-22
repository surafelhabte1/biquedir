import { withTenantTransaction, type TenantTransaction } from "@biquedir/database";
import type { ProductCode } from "@biquedir/contracts";
import type { MembershipRole } from "@biquedir/contracts/edir";
import { authorizeTenantOperation } from "../authorization/index.ts";
import type { AuthenticatedTenantContext } from "../tenant-context/index.ts";
import { AuthorizationDeniedError } from "../permissions/index.ts";

export interface AuthorizedProductWorkspace {
  workspaceId: string;
  name: string;
  /** Short public code (ED_0037, EQ-0001), used in page URLs. */
  organizationCode: string;
  status: string;
  audience: "ADMIN" | "MEMBER";
  role: string;
  membershipRole?: MembershipRole;
}

function assignmentMatchesWorkspace(
  assignment: {
    domainScope: string | null;
    resourceType: string | null;
    resourceId: string | null;
    roleRef: { domainScope: string | null; roleCode: string };
  },
  product: ProductCode,
  workspaceId: string,
) {
  const scopeMatches = (scope: string | null) => scope === null || scope === product;
  const resourceMatches = assignment.resourceType === null
    ? assignment.resourceId === null
    : assignment.resourceType === `${product}_WORKSPACE`
      && (assignment.resourceId === null || assignment.resourceId === workspaceId);
  return scopeMatches(assignment.domainScope) && scopeMatches(assignment.roleRef.domainScope) && resourceMatches;
}

/**
 * Matches the API's subscription lapse suspension (SUBSCRIPTION_LAPSED_REASON in
 * apps/api/src/platform/subscription-plans/entitlements.ts); kept in sync by hand
 * because this package cannot import from the API.
 */
export function isSubscriptionLapsed(workspace: { status: string; profileJson: unknown }) {
  const profile = workspace.profileJson;
  return workspace.status === "SUSPENDED"
    && !!profile && typeof profile === "object" && !Array.isArray(profile)
    && (profile as Record<string, unknown>).suspensionReason === "SUBSCRIPTION_LAPSED";
}

/** Lists only workspaces the authenticated tenant context can access at the requested permission. */
export async function authorizedProductWorkspaces(
  context: AuthenticatedTenantContext,
  product: ProductCode,
  permissionCode: `${ProductCode}_WORKSPACE_ACCESS` | `${ProductCode}_WORKSPACE_READ`,
  now: Date = new Date(),
  transaction?: TenantTransaction,
): Promise<AuthorizedProductWorkspace[]> {
  const evaluate = async (tx: TenantTransaction) => {
    const rows = product === "EDIR"
      ? await tx.edirWorkspace.findMany({ where: { tenantId: context.tenantId, status: { not: "DECOMMISSIONED" } }, select: { edirWorkspaceId: true, name: true, organizationCode: true, status: true, profileJson: true }, orderBy: [{ createdAt: "desc" }, { edirWorkspaceId: "asc" }] })
      : await tx.equbWorkspace.findMany({ where: { tenantId: context.tenantId, status: { not: "DECOMMISSIONED" } }, select: { equbWorkspaceId: true, name: true, organizationCode: true, status: true }, orderBy: [{ createdAt: "desc" }, { equbWorkspaceId: "asc" }] });
    const assignments = await tx.platformRoleAssignment.findMany({
      where: {
        userId: context.userId,
        tenantId: context.tenantId,
        tenantAccessId: context.tenantAccessId,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
        roleRef: { status: "ACTIVE" },
      },
      select: { domainScope: true, resourceType: true, resourceId: true, roleRef: { select: { roleCode: true, domainScope: true } } },
    });
    const workspaceIds = rows.map((row) => "edirWorkspaceId" in row ? row.edirWorkspaceId : row.equbWorkspaceId);
    const membershipRoles = product === "EDIR" && rows.length
      ? await tx.edirMembership.findMany({
        // A successor heads the household through currentHeadUserId.
        where: { tenantId: context.tenantId, OR: [{ userId: context.userId }, { currentHeadUserId: context.userId }], edirWorkspaceId: { in: rows.map((row) => "edirWorkspaceId" in row ? row.edirWorkspaceId : row.equbWorkspaceId) } },
        select: { edirWorkspaceId: true, memberRole: true, currentStatus: true, currentHeadUserId: true },
      })
      : [];
    const membershipsByWorkspace = new Map<string, typeof membershipRoles>();
    for (const membership of membershipRoles) {
      const memberships = membershipsByWorkspace.get(membership.edirWorkspaceId) ?? [];
      memberships.push(membership);
      membershipsByWorkspace.set(membership.edirWorkspaceId, memberships);
    }
    const equbMemberWorkspaces = new Set<string>();
    if (product === "EQUB" && rows.length) {
      const [participations, sharedPositions] = await Promise.all([
        tx.equbCycleParticipation.findMany({
          where: {
            tenantId: context.tenantId,
            userId: context.userId,
            currentStatus: "ACTIVE",
            equbCycleRef: { is: { equbWorkspaceId: { in: workspaceIds } } },
          },
          select: { equbCycleRef: { select: { equbWorkspaceId: true } } },
        }),
        tx.equbPositionShareHolder.findMany({
          where: {
            tenantId: context.tenantId,
            userId: context.userId,
            currentStatus: "ACTIVE",
            primaryRef: { is: { currentStatus: "ACTIVE" } },
            equbCycleRef: { is: { equbWorkspaceId: { in: workspaceIds } } },
          },
          select: { equbCycleRef: { select: { equbWorkspaceId: true } } },
        }),
      ]);
      for (const row of [...participations, ...sharedPositions]) {
        equbMemberWorkspaces.add(row.equbCycleRef.equbWorkspaceId);
      }
    }

    const available: AuthorizedProductWorkspace[] = [];
    for (const row of rows) {
      const workspaceId = "edirWorkspaceId" in row ? row.edirWorkspaceId : row.equbWorkspaceId;
      const memberships = membershipsByWorkspace.get(workspaceId) ?? [];
      // An EDIR suspended because its subscription lapsed is closed to everyone until it is renewed.
      if ("profileJson" in row && isSubscriptionLapsed(row)) continue;
      try {
        await authorizeTenantOperation(context, {
          permissionCode,
          domainScope: product,
          productCode: product,
          resourceType: `${product}_WORKSPACE`,
          resourceId: workspaceId,
        }, now, tx);
      } catch (error) {
        if (error instanceof AuthorizationDeniedError) continue;
        throw error;
      }
      const matchingAssignments = assignments.filter((assignment) => assignmentMatchesWorkspace(assignment, product, workspaceId));
      const hasMemberAssignment = matchingAssignments.some(({ roleRef }) => roleRef.roleCode === `${product}_MEMBER`);
      const hasAdministrativeAssignment = matchingAssignments.some(({ roleRef }) => roleRef.roleCode !== `${product}_MEMBER`);
      if (hasMemberAssignment && !hasAdministrativeAssignment) {
        if (product === "EDIR" && !memberships.some(({ currentStatus }) => currentStatus === "ACTIVE")) continue;
        if (product === "EQUB" && !equbMemberWorkspaces.has(workspaceId)) continue;
      }
      const audience = matchingAssignments.length > 0 && matchingAssignments.every(({ roleRef }) => roleRef.roleCode === `${product}_MEMBER`)
        ? "MEMBER"
        : "ADMIN";
      const role = matchingAssignments.find(({ roleRef }) => roleRef.roleCode !== `${product}_MEMBER`)?.roleRef.roleCode ?? "MEMBER";
      const membership = memberships.find(({ currentStatus, currentHeadUserId }) => currentStatus === "ACTIVE" && currentHeadUserId === context.userId)
        ?? memberships.find(({ currentStatus }) => currentStatus === "ACTIVE");
      // An office never passes to a successor with the household, but a successor can be
      // appointed later: then the household role is their own office, held through an
      // officer assignment. Without that assignment they head the household as a member.
      const membershipRole = (membership && membership.currentHeadUserId === context.userId
        ? (membership.memberRole !== "MEMBER" && role === membership.memberRole ? membership.memberRole : "MEMBER")
        : membership?.memberRole) as MembershipRole | undefined;
      available.push({ workspaceId, name: row.name, organizationCode: row.organizationCode, status: row.status, audience, role, ...(membershipRole ? { membershipRole } : {}) });
    }
    return available;
  };
  return transaction ? evaluate(transaction) : withTenantTransaction(context.tenantId, evaluate);
}
