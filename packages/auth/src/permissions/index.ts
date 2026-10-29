export const AUTHORIZATION_DOMAIN_SCOPES = [
  "PLATFORM",
  "EDIR",
  "EQUB",
  "SHARED",
] as const;

export type AuthorizationDomainScope =
  (typeof AUTHORIZATION_DOMAIN_SCOPES)[number];

export const AUTHORIZATION_PRODUCT_CODES = [
  "EDIR",
  "EQUB",
] as const;

export type AuthorizationProductCode =
  (typeof AUTHORIZATION_PRODUCT_CODES)[number];

export interface AuthorizationRequest {
  permissionCode: string;
  productCode?: AuthorizationProductCode;
  domainScope?: AuthorizationDomainScope;
  resourceType?: string;
  resourceId?: string;
}

export interface AuthorizationGrant {
  userId: string;
  tenantId: string;
  tenantAccessId: string;
  roleAssignmentId: string;
  roleId: string;
  permissionCode: string;
}

export class AuthorizationDeniedError extends Error {
  constructor(message = "Authorization denied.") {
    super(message);
    this.name = "AuthorizationDeniedError";
  }
}

export function assertAuthorizationRequest(
  request: AuthorizationRequest,
): AuthorizationRequest {
  if (!request.permissionCode?.trim()) {
    throw new AuthorizationDeniedError(
      "Authorization requires a permission code.",
    );
  }

  if (
    request.resourceId !== undefined &&
    !request.resourceType?.trim()
  ) {
    throw new AuthorizationDeniedError(
      "Resource identifier requires a resource type.",
    );
  }

  return request;
}