import { auth, Permissions, TenantContext } from "@biquedir/auth";

import {
  AuthenticationRequiredError,
  resolveAuthorizedRequest,
} from "../../src/platform/identity-access/authenticated-request.js";

const TEST_EMAIL = "stage22-8b-auth-proof@biquedir.test";

const TEST_PASSWORD = "Biquedir-Stage22-8B-Proof-2026!";

const USER_ID = "79000000-0000-4000-8000-000000000301";

const TENANT_A = "79000000-0000-4000-8000-000000000010";

const TENANT_B = "79000000-0000-4000-8000-000000000020";

const TENANT_ACCESS_ID = "79000000-0000-4000-8000-000000000101";

const ROLE_ID = "79000000-0000-4000-8000-000000000401";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function expectError(
  label: string,
  expected:
    | typeof AuthenticationRequiredError
    | typeof TenantContext.TenantContextResolutionError
    | typeof Permissions.AuthorizationDeniedError,
  action: () => Promise<unknown>,
): Promise<void> {
  try {
    await action();
  } catch (error) {
    assert(
      error instanceof expected,
      `${label}: unexpected error type: ${
        error instanceof Error
          ? `${error.name}: ${error.message}`
          : String(error)
      }`,
    );

    console.log(`[PASS] ${label}`);
    return;
  }

  throw new Error(`ASSERTION FAILED: ${label}: unexpectedly succeeded.`);
}

function cookieHeaderFromResponse(headers: Headers): string {
  const compatibleHeaders = headers as Headers & {
    getSetCookie?: () => string[];
  };

  const setCookies =
    compatibleHeaders.getSetCookie?.() ??
    (() => {
      const value = headers.get("set-cookie");
      return value ? [value] : [];
    })();

  assert(
    setCookies.length > 0,
    "Better Auth sign-in returned no session cookie.",
  );

  const cookies = setCookies
    .map((value) => value.split(";", 1)[0])
    .filter(
      (value): value is string => typeof value === "string" && value.length > 0,
    );

  assert(cookies.length > 0, "Could not construct request Cookie header.");

  return cookies.join("; ");
}

async function main(): Promise<void> {
  console.log("");
  console.log("=== BIQUEDIR Stage 22.8B Full Auth Boundary Verification ===");

  // ----------------------------------------------------------
  // A. Missing authentication session
  // ----------------------------------------------------------

  await expectError(
    "Missing session denied at authentication boundary",
    AuthenticationRequiredError,
    () =>
      resolveAuthorizedRequest(new Headers(), TENANT_A, {
        permissionCode: "EDIR_MEMBER_READ",
        productCode: "EDIR",
        domainScope: "EDIR",
      }),
  );

  // ----------------------------------------------------------
  // B. Real Better Auth credential sign-in and session
  // ----------------------------------------------------------

  const signIn = await auth.api.signInEmail({
    returnHeaders: true,
    body: {
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
    },
  });

  assert(
    signIn.headers instanceof Headers,
    "Better Auth sign-in did not return Headers.",
  );

  const authenticatedUserId = signIn.response.user.id;

  assert(
    typeof authenticatedUserId === "string" && authenticatedUserId.length > 0,
    "Better Auth sign-in returned no AuthUser ID.",
  );

  const cookie = cookieHeaderFromResponse(signIn.headers);

  const authenticatedHeaders = new Headers({
    cookie,
  });

  const session = await auth.api.getSession({
    headers: authenticatedHeaders,
  });

  assert(
    session?.user?.id === authenticatedUserId,
    "Session cookie did not resolve expected AuthUser.",
  );

  console.log("[PASS] Real Better Auth credential session established.");

  // ----------------------------------------------------------
  // C. Authenticated user attempts unauthorized tenant
  // ----------------------------------------------------------

  await expectError(
    "Authenticated session cannot select unauthorized tenant",
    TenantContext.TenantContextResolutionError,
    () =>
      resolveAuthorizedRequest(authenticatedHeaders, TENANT_B, {
        permissionCode: "EDIR_MEMBER_READ",
        productCode: "EDIR",
        domainScope: "EDIR",
      }),
  );

  // ----------------------------------------------------------
  // D. Valid tenant but missing permission
  // ----------------------------------------------------------

  await expectError(
    "Authenticated tenant request without permission denied",
    Permissions.AuthorizationDeniedError,
    () =>
      resolveAuthorizedRequest(authenticatedHeaders, TENANT_A, {
        permissionCode: "EDIR_MEMBER_DELETE",
        productCode: "EDIR",
        domainScope: "EDIR",
      }),
  );

  // ----------------------------------------------------------
  // E. Complete authenticated authorization chain
  // ----------------------------------------------------------

  const result = await resolveAuthorizedRequest(
    authenticatedHeaders,
    TENANT_A,
    {
      permissionCode: "EDIR_MEMBER_READ",
      productCode: "EDIR",
      domainScope: "EDIR",
    },
  );

  assert(
    result.authUserId === authenticatedUserId,
    "Authorized request returned wrong AuthUser.",
  );

  assert(
    result.tenant.authUserId === authenticatedUserId,
    "Tenant context returned wrong AuthUser.",
  );

  assert(
    result.tenant.userId === USER_ID,
    "Tenant context returned wrong PlatformUserAccount.",
  );

  assert(
    result.tenant.tenantId === TENANT_A,
    "Tenant context returned wrong tenant.",
  );

  assert(
    result.tenant.tenantAccessId === TENANT_ACCESS_ID,
    "Tenant context returned wrong TenantAccess.",
  );

  assert(
    result.authorization.userId === USER_ID,
    "Authorization returned wrong platform user.",
  );

  assert(
    result.authorization.tenantId === TENANT_A,
    "Authorization returned wrong tenant.",
  );

  assert(
    result.authorization.tenantAccessId === TENANT_ACCESS_ID,
    "Authorization returned wrong TenantAccess.",
  );

  assert(
    result.authorization.roleId === ROLE_ID,
    "Authorization returned wrong role.",
  );

  assert(
    result.authorization.permissionCode === "EDIR_MEMBER_READ",
    "Authorization returned wrong permission.",
  );

  console.log(
    "[PASS] Full session -> identity -> tenant -> authorization chain verified.",
  );

  console.log("");
  console.log("==================================================");
  console.log(" STAGE 22.8B FULL AUTH BOUNDARY PASS");
  console.log("==================================================");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
