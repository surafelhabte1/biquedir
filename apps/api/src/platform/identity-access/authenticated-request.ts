import { auth, Authorization, TenantContext } from "@biquedir/auth";

import type {
  AuthorizationGrant,
  AuthorizationRequest,
} from "@biquedir/auth/permissions";

import type { AuthenticatedTenantContext } from "@biquedir/auth/tenant-context";

export interface AuthenticatedAuthorizedRequest {
  authUserId: string;
  tenant: AuthenticatedTenantContext;
  authorization: AuthorizationGrant;
}

export class AuthenticationRequiredError extends Error {
  constructor(message = "Authentication required.") {
    super(message);
    this.name = "AuthenticationRequiredError";
  }
}

export async function resolveAuthenticatedTenantRequest(
  headers: Headers,
  requestedTenantId: string,
  now: Date = new Date(),
) {
  const session = await auth.api.getSession({ headers });
  if (!session?.user?.id) throw new AuthenticationRequiredError();
  const tenant = await TenantContext.resolveAuthenticatedTenantContext(session.user.id, requestedTenantId, now);
  return { authUserId: session.user.id, tenant };
}

/**
 * Resolves and authorizes one authenticated tenant operation.
 *
 * Security ownership remains deliberately separated:
 *
 * Better Auth:
 *   proves the HTTP authentication session.
 *
 * TenantContext:
 *   proves that the authenticated BIQUEDIR platform identity has
 *   active/effective access to the requested tenant.
 *
 * Authorization:
 *   proves that the tenant identity may perform the requested
 *   operation under the applicable product/domain/resource scope.
 *
 * This API boundary intentionally performs no direct database
 * authorization queries and establishes no RLS context itself.
 */
export async function resolveAuthorizedRequest(
  headers: Headers,
  requestedTenantId: string,
  authorizationRequest: AuthorizationRequest,
  now: Date = new Date(),
): Promise<AuthenticatedAuthorizedRequest> {
  const session = await auth.api.getSession({ headers });
  if (!session?.user?.id) throw new AuthenticationRequiredError();

  // Resolve the platform identity, prove tenant access, and authorize in ONE transaction
  // (previously three). Behavior and security are unchanged; see Authorization.resolveAndAuthorize.
  const { tenant, authorization } = await Authorization.resolveAndAuthorize(
    session.user.id,
    requestedTenantId,
    authorizationRequest,
    now,
  );

  return {
    authUserId: session.user.id,
    tenant,
    authorization,
  };
}
