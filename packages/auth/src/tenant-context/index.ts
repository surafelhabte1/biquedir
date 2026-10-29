import {
  assertTenantId,
  prisma,
  withTenantTransaction,
} from "@biquedir/database";

export interface AuthenticatedTenantContext {
  authUserId: string;
  userId: string;
  tenantAccessId: string;
  tenantId: string;
  personId: string | null;
}

export class TenantContextResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenantContextResolutionError";
  }
}

export async function resolveAuthenticatedTenantContext(
  authUserId: string,
  requestedTenantId: string,
  now: Date = new Date(),
): Promise<AuthenticatedTenantContext> {
  if (!authUserId) {
    throw new TenantContextResolutionError(
      "Authenticated user identity is required.",
    );
  }

  let tenantId: string;

  try {
    tenantId = assertTenantId(requestedTenantId);
  } catch {
    throw new TenantContextResolutionError(
      "Requested tenant identifier is invalid.",
    );
  }

  /*
   * PlatformUserAccount is the global BIQUEDIR platform identity.
   * It is intentionally resolved before tenant scope is established.
   */
  const platformUser =
    await prisma.platformUserAccount.findUnique({
      where: {
        authUserId,
      },
      select: {
        userId: true,
        accountStatus: true,
      },
    });

  if (
    !platformUser ||
    platformUser.accountStatus !== "ACTIVE"
  ) {
    throw new TenantContextResolutionError(
      "Authenticated identity has no active platform account.",
    );
  }

  /*
   * requestedTenantId is still UNTRUSTED here.
   *
   * We establish it only as a transaction-local RLS candidate scope.
   * This does not authorize the tenant.
   *
   * RLS restricts the TenantAccess lookup to that tenant, while the
   * query below proves whether the authenticated platform user actually
   * has an active and effective TenantAccess relationship there.
   */
  const tenantAccess =
    await withTenantTransaction(
      tenantId,
      async (tx) =>
        tx.platformTenantAccess.findFirst({
          where: {
            userId: platformUser.userId,
            tenantId,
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
            tenantId: true,
            personId: true,
          },
        }),
    );

  if (!tenantAccess) {
    throw new TenantContextResolutionError(
      "Authenticated user does not have active access to the requested tenant.",
    );
  }

  return {
    authUserId,
    userId: platformUser.userId,
    tenantAccessId: tenantAccess.tenantAccessId,
    tenantId: tenantAccess.tenantId,
    personId: tenantAccess.personId,
  };
}