import {
  withTenantTransaction,
  withPlatformUserDiscoveryTransaction,
  type TenantTransaction,
} from "@biquedir/database";

import type { AuthenticatedTenantContext } from "../tenant-context/index.ts";

import {
  assertAuthorizationRequest,
  AuthorizationDeniedError,
  type AuthorizationDomainScope,
  type AuthorizationGrant,
  type AuthorizationRequest,
} from "../permissions/index.ts";

function domainMatches(
  assignmentDomain: string | null,
  roleDomain: string | null,
  requestedDomain: AuthorizationDomainScope | undefined,
): boolean {
  if (assignmentDomain !== null && requestedDomain !== assignmentDomain) {
    return false;
  }

  if (roleDomain !== null && requestedDomain !== roleDomain) {
    return false;
  }

  return true;
}

function resourceMatches(
  assignmentResourceType: string | null,
  assignmentResourceId: string | null,
  requestedResourceType: string | undefined,
  requestedResourceId: string | undefined,
): boolean {
  /*
   * A resource ID without a resource type is structurally ambiguous
   * and must never authorize.
   */
  if (assignmentResourceId !== null && assignmentResourceType === null) {
    return false;
  }

  if (assignmentResourceType === null) {
    return true;
  }

  if (requestedResourceType !== assignmentResourceType) {
    return false;
  }

  if (assignmentResourceId === null) {
    return true;
  }

  return requestedResourceId === assignmentResourceId;
}

/** Global authority is independent of tenant access. No operational grants implied. */
export async function hasPlatformEntryAuthority(
  userId: string,
  now: Date,
): Promise<boolean> {
  return withPlatformUserDiscoveryTransaction(userId, async (tx) => {
    const assignments = await tx.platformRoleAssignment.findMany({
      where: {
        userId,
        tenantId: null,
        tenantAccessId: null,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
      select: {
        domainScope: true,
        resourceType: true,
        resourceId: true,
        roleRef: {
          select: {
            ownerScope: true,
            tenantId: true,
            status: true,
            domainScope: true,
            platformrolepermissionByRoleId: {
              where: { permissionRef: { permissionCode: "PLATFORM_ACCESS" } },
              select: { permissionId: true },
            },
          },
        },
      },
    });
    return assignments.some((assignment) => {
      const role = assignment.roleRef;
      return (
        role.ownerScope === "PLATFORM" &&
        role.tenantId === null &&
        role.status === "ACTIVE" &&
        domainMatches(assignment.domainScope, role.domainScope, "PLATFORM") &&
        resourceMatches(
          assignment.resourceType,
          assignment.resourceId,
          undefined,
          undefined,
        ) &&
        role.platformrolepermissionByRoleId.length > 0
      );
    });
  });
}

export async function authorizeTenantOperation(
  context: AuthenticatedTenantContext,
  requestInput: AuthorizationRequest,
  now: Date = new Date(),
  transaction?: TenantTransaction,
): Promise<AuthorizationGrant> {
  const request = assertAuthorizationRequest(requestInput);

  const evaluate = async (tx: TenantTransaction): Promise<AuthorizationGrant> => {
    /*
     * Revalidate TenantAccess at the authorization boundary.
     *
     * Authentication and tenant-context resolution may have happened
     * earlier. Authorization must not rely on stale tenant access.
     */
    const tenantAccess = await tx.platformTenantAccess.findFirst({
      where: {
        tenantAccessId: context.tenantAccessId,
        userId: context.userId,
        tenantId: context.tenantId,
        accessStatus: "ACTIVE",
        effectiveFrom: {
          lte: now,
        },
        OR: [
          {
            effectiveTo: null,
          },
          {
            effectiveTo: {
              gt: now,
            },
          },
        ],
      },
      select: {
        tenantAccessId: true,
      },
    });

    if (!tenantAccess) {
      throw new AuthorizationDeniedError();
    }

    /*
     * Product enablement is independent from user permission.
     */
    if (request.productCode !== undefined) {
      const productAccess = await tx.platformTenantProductAccess.findFirst({
        where: {
          tenantId: context.tenantId,
          productCode: request.productCode,
          enabled: true,
          effectiveFrom: {
            lte: now,
          },
          OR: [
            {
              effectiveTo: null,
            },
            {
              effectiveTo: {
                gt: now,
              },
            },
          ],
        },
        select: {
          tenantProductAccessId: true,
        },
      });

      if (!productAccess) {
        throw new AuthorizationDeniedError();
      }
    }

    /*
     * Load only effective assignments belonging to the already
     * validated tenant relationship.
     */
    const assignments = await tx.platformRoleAssignment.findMany({
      where: {
        userId: context.userId,
        tenantAccessId: context.tenantAccessId,
        tenantId: context.tenantId,
        effectiveFrom: {
          lte: now,
        },
        OR: [
          {
            effectiveTo: null,
          },
          {
            effectiveTo: {
              gt: now,
            },
          },
        ],
      },
      select: {
        roleAssignmentId: true,
        domainScope: true,
        resourceType: true,
        resourceId: true,

        roleRef: {
          select: {
            roleId: true,
            ownerScope: true,
            tenantId: true,
            domainScope: true,
            status: true,

            platformrolepermissionByRoleId: {
              where: {
                permissionRef: {
                  permissionCode: request.permissionCode,
                },
              },
              select: {
                permissionRef: {
                  select: {
                    permissionCode: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    for (const assignment of assignments) {
      const role = assignment.roleRef;

      if (role.status !== "ACTIVE") {
        continue;
      }

      /*
       * Defensive ownership consistency.
       *
       * Invalid role/assignment combinations fail closed even if
       * malformed state somehow exists in PostgreSQL.
       */
      if (role.ownerScope === "PLATFORM") {
        if (role.tenantId !== null) {
          continue;
        }
      } else if (role.ownerScope === "TENANT") {
        if (role.tenantId !== context.tenantId) {
          continue;
        }
      } else {
        continue;
      }

      if (
        !domainMatches(
          assignment.domainScope,
          role.domainScope,
          request.domainScope,
        )
      ) {
        continue;
      }

      if (
        !resourceMatches(
          assignment.resourceType,
          assignment.resourceId,
          request.resourceType,
          request.resourceId,
        )
      ) {
        continue;
      }

      const permission = role.platformrolepermissionByRoleId[0]?.permissionRef;

      if (!permission) {
        continue;
      }

      return {
        userId: context.userId,
        tenantId: context.tenantId,
        tenantAccessId: context.tenantAccessId,
        roleAssignmentId: assignment.roleAssignmentId,
        roleId: role.roleId,
        permissionCode: permission.permissionCode,
      };
    }

    throw new AuthorizationDeniedError();
  };
  return transaction ? evaluate(transaction) : withTenantTransaction(context.tenantId, evaluate);
}
