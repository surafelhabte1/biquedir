import {
  prisma,
  disconnectDatabase,
  withTenantTransaction,
} from "@biquedir/database";

import {
  resolveAuthenticatedTenantContext,
  TenantContextResolutionError,
} from "../src/tenant-context/index.ts";

const AUTH_ACTIVE = "76000000-0000-4000-8000-000000000001";
const AUTH_FUTURE = "76000000-0000-4000-8000-000000000002";
const AUTH_EXPIRED = "76000000-0000-4000-8000-000000000003";
const AUTH_INACTIVE_ACCESS = "76000000-0000-4000-8000-000000000004";
const AUTH_INACTIVE_ACCOUNT = "76000000-0000-4000-8000-000000000005";

const TENANT_A = "76000000-0000-4000-8000-000000000010";
const TENANT_B = "76000000-0000-4000-8000-000000000020";

const PERSON_A = "76000000-0000-4000-8000-000000000201";
const PERSON_B = "76000000-0000-4000-8000-000000000202";

function assert(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function expectDenied(
  label: string,
  action: () => Promise<unknown>,
): Promise<void> {
  try {
    await action();
  } catch (error) {
    assert(
      error instanceof TenantContextResolutionError,
      `${label}: expected TenantContextResolutionError.`,
    );

    console.log(`[PASS] ${label}`);
    return;
  }

  throw new Error(
    `ASSERTION FAILED: ${label}: request unexpectedly succeeded.`,
  );
}

async function main(): Promise<void> {
  console.log("");
  console.log("=== BIQUEDIR Tenant Context Security Verification ===");

  // ----------------------------------------------------------
  // A. Prove actual runtime database role
  // ----------------------------------------------------------

  const roleRows = await prisma.$queryRaw<
    Array<{
      current_user: string;
      session_user: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
    }>
  >`
    SELECT
      current_user,
      session_user,
      r.rolsuper,
      r.rolbypassrls
    FROM pg_roles r
    WHERE r.rolname = current_user
  `;

  assert(roleRows.length === 1, "Could not resolve runtime DB role.");

  const role = roleRows[0];

  assert(
    role.current_user === "biquedir_app",
    `Expected biquedir_app, connected as ${role.current_user}.`,
  );

  assert(
    role.rolsuper === false,
    "Application role must not be PostgreSQL superuser.",
  );

  assert(
    role.rolbypassrls === false,
    "Application role must not have BYPASSRLS.",
  );

  console.log(
    "[PASS] Runtime connection is restricted biquedir_app without RLS bypass.",
  );

  // ----------------------------------------------------------
  // B. Authorized tenant
  // ----------------------------------------------------------

  const context =
    await resolveAuthenticatedTenantContext(
      AUTH_ACTIVE,
      TENANT_A,
    );

  assert(context.authUserId === AUTH_ACTIVE, "authUserId mismatch.");
  assert(context.tenantId === TENANT_A, "tenantId mismatch.");
  assert(context.personId === null, "personId should remain nullable.");

  console.log("[PASS] Authorized Tenant A resolved.");

  // ----------------------------------------------------------
  // C. Same user cannot choose Tenant B
  // ----------------------------------------------------------

  await expectDenied(
    "Unauthorized Tenant B denied",
    () =>
      resolveAuthenticatedTenantContext(
        AUTH_ACTIVE,
        TENANT_B,
      ),
  );

  // ----------------------------------------------------------
  // D. Malformed tenant ID
  // ----------------------------------------------------------

  await expectDenied(
    "Malformed tenant identifier denied",
    () =>
      resolveAuthenticatedTenantContext(
        AUTH_ACTIVE,
        "not-a-valid-uuid",
      ),
  );

  // ----------------------------------------------------------
  // E. Valid arbitrary tenant UUID
  // ----------------------------------------------------------

  await expectDenied(
    "Arbitrary valid tenant UUID denied",
    () =>
      resolveAuthenticatedTenantContext(
        AUTH_ACTIVE,
        "76000000-0000-4000-8000-999999999999",
      ),
  );

  // ----------------------------------------------------------
  // F. Future access
  // ----------------------------------------------------------

  await expectDenied(
    "Future tenant access denied",
    () =>
      resolveAuthenticatedTenantContext(
        AUTH_FUTURE,
        TENANT_A,
      ),
  );

  // ----------------------------------------------------------
  // G. Expired access
  // ----------------------------------------------------------

  await expectDenied(
    "Expired tenant access denied",
    () =>
      resolveAuthenticatedTenantContext(
        AUTH_EXPIRED,
        TENANT_A,
      ),
  );

  // ----------------------------------------------------------
  // H. Inactive access
  // ----------------------------------------------------------

  await expectDenied(
    "Inactive tenant access denied",
    () =>
      resolveAuthenticatedTenantContext(
        AUTH_INACTIVE_ACCESS,
        TENANT_A,
      ),
  );

  // ----------------------------------------------------------
  // I. Inactive platform account
  // ----------------------------------------------------------

  await expectDenied(
    "Inactive platform account denied",
    () =>
      resolveAuthenticatedTenantContext(
        AUTH_INACTIVE_ACCOUNT,
        TENANT_A,
      ),
  );

  // ----------------------------------------------------------
  // J. Actual Tenant A RLS visibility
  // ----------------------------------------------------------

  const tenantAPeople =
    await withTenantTransaction(
      context.tenantId,
      async (tx) =>
        tx.platformPerson.findMany({
          where: {
            personId: {
              in: [PERSON_A, PERSON_B],
            },
          },
          select: {
            personId: true,
            tenantId: true,
            givenName: true,
          },
        }),
    );

  assert(
    tenantAPeople.length === 1,
    `Tenant A expected exactly 1 fixture person but saw ${tenantAPeople.length}.`,
  );

  assert(
    tenantAPeople[0]?.personId === PERSON_A,
    "Tenant A did not see its own expected person.",
  );

  assert(
    tenantAPeople[0]?.tenantId === TENANT_A,
    "Tenant A result contains wrong tenant.",
  );

  assert(
    !tenantAPeople.some(
      (person) => person.personId === PERSON_B,
    ),
    "Tenant A could see Tenant B person.",
  );

  console.log(
    "[PASS] Tenant A sees its own person and cannot see Tenant B person.",
  );

  // ----------------------------------------------------------
  // K. Missing RLS context must expose nothing
  // ----------------------------------------------------------

  const withoutContext = await prisma.platformPerson.findMany({
    where: {
      personId: {
        in: [PERSON_A, PERSON_B],
      },
    },
  });

  assert(
    withoutContext.length === 0,
    "Restricted role saw tenant data without tenant context.",
  );

  console.log(
    "[PASS] Restricted role sees no tenant-owned person rows without context.",
  );

  // ----------------------------------------------------------
  // L. Ensure transaction-local context does not leak
  // ----------------------------------------------------------

  const afterTransaction = await prisma.platformPerson.findMany({
    where: {
      personId: {
        in: [PERSON_A, PERSON_B],
      },
    },
  });

  assert(
    afterTransaction.length === 0,
    "Tenant context leaked beyond transaction boundary.",
  );

  console.log("[PASS] Tenant context does not leak after transaction.");

  console.log("");
  console.log("==================================================");
  console.log(" STAGE 22.6D TENANT CONTEXT SECURITY PASS");
  console.log("==================================================");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });