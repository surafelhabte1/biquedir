import {
  disconnectDatabase,
  prisma,
  withTenantTransaction,
} from "@biquedir/database";

import {
  authorizeTenantOperation,
} from "../src/authorization/index.ts";

import {
  AuthorizationDeniedError,
} from "../src/permissions/index.ts";

import type {
  AuthenticatedTenantContext,
} from "../src/tenant-context/index.ts";

const TENANT_A =
  "78000000-0000-4000-8000-000000000010";

const TENANT_B =
  "78000000-0000-4000-8000-000000000020";

const USER_ID =
  "78000000-0000-4000-8000-000000000301";

const TENANT_ACCESS_ID =
  "78000000-0000-4000-8000-000000000101";

const ROLE_ID =
  "78000000-0000-4000-8000-000000000401";

const ASSIGNMENT_ID =
  "78000000-0000-4000-8000-000000000501";

const RESOURCE_A =
  "78000000-0000-4000-8000-000000000601";

const RESOURCE_B =
  "78000000-0000-4000-8000-000000000602";

const context: AuthenticatedTenantContext = {
  authUserId:
    "78000000-0000-4000-8000-000000000001",
  userId: USER_ID,
  tenantAccessId: TENANT_ACCESS_ID,
  tenantId: TENANT_A,
  personId: null,
};

function assert(
  condition: unknown,
  message: string,
): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function expectDenied(
  label: string,
  work: () => Promise<unknown>,
): Promise<void> {
  try {
    await work();
  } catch (error) {
    assert(
      error instanceof AuthorizationDeniedError,
      `${label}: expected AuthorizationDeniedError.`,
    );

    console.log(`[PASS] ${label}`);
    return;
  }

  throw new Error(
    `${label}: authorization unexpectedly allowed.`,
  );
}

async function main(): Promise<void> {
  console.log("");
  console.log(
    "=== BIQUEDIR Authorization Security Verification ===",
  );

  const roleRows =
    await prisma.$queryRaw<
      Array<{
        current_user: string;
        rolsuper: boolean;
        rolbypassrls: boolean;
      }>
    >`
      SELECT
        current_user,
        r.rolsuper,
        r.rolbypassrls
      FROM pg_roles r
      WHERE r.rolname = current_user
    `;

  const runtimeRole = roleRows[0];

  assert(
    runtimeRole?.current_user === "biquedir_app" &&
      runtimeRole.rolsuper === false &&
      runtimeRole.rolbypassrls === false,
    "Runtime must use restricted biquedir_app.",
  );

  console.log(
    "[PASS] Runtime connection is restricted biquedir_app without RLS bypass.",
  );

  const grant =
    await authorizeTenantOperation(
      context,
      {
        permissionCode: "EDIR_MEMBER_READ",
        productCode: "EDIR",
        domainScope: "EDIR",
      },
    );

  assert(
    grant.userId === USER_ID &&
      grant.tenantId === TENANT_A &&
      grant.tenantAccessId === TENANT_ACCESS_ID &&
      grant.roleId === ROLE_ID &&
      grant.roleAssignmentId === ASSIGNMENT_ID &&
      grant.permissionCode === "EDIR_MEMBER_READ",
    "Valid authorization returned unexpected grant.",
  );

  console.log(
    "[PASS] Valid tenant permission authorized.",
  );

  await expectDenied(
    "Permission absent from role denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_DELETE",
          productCode: "EDIR",
          domainScope: "EDIR",
        },
      ),
  );

  await expectDenied(
    "Disabled EQUB product denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_READ",
          productCode: "EQUB",
          domainScope: "EDIR",
        },
      ),
  );

  await expectDenied(
    "Domain mismatch denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_READ",
          productCode: "EDIR",
          domainScope: "EQUB",
        },
      ),
  );

  const typeWideGrant =
    await authorizeTenantOperation(
      context,
      {
        permissionCode: "EDIR_MEMBER_RESOURCE",
        productCode: "EDIR",
        domainScope: "EDIR",
        resourceType: "EDIR_WORKSPACE",
        resourceId: RESOURCE_B,
      },
    );

  assert(
    typeWideGrant.permissionCode ===
      "EDIR_MEMBER_RESOURCE",
    "Type-wide resource authorization failed.",
  );

  console.log(
    "[PASS] Type-wide resource assignment authorized matching resource type.",
  );

  const exactGrant =
    await authorizeTenantOperation(
      context,
      {
        permissionCode: "EDIR_MEMBER_EXACT",
        productCode: "EDIR",
        domainScope: "EDIR",
        resourceType: "EDIR_WORKSPACE",
        resourceId: RESOURCE_A,
      },
    );

  assert(
    exactGrant.permissionCode ===
      "EDIR_MEMBER_EXACT",
    "Exact-resource authorization failed.",
  );

  console.log(
    "[PASS] Exact resource assignment authorized.",
  );

  await expectDenied(
    "Specific resource mismatch denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_EXACT",
          productCode: "EDIR",
          domainScope: "EDIR",
          resourceType: "EDIR_WORKSPACE",
          resourceId: RESOURCE_B,
        },
      ),
  );

  await expectDenied(
    "Resource type mismatch denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_RESOURCE",
          productCode: "EDIR",
          domainScope: "EDIR",
          resourceType: "EQUB_CYCLE",
          resourceId: RESOURCE_A,
        },
      ),
  );

  await expectDenied(
    "Request resource ID without type denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_READ",
          productCode: "EDIR",
          domainScope: "EDIR",
          resourceId: RESOURCE_A,
        },
      ),
  );

  /*
   * State-transition security checks.
   *
   * Each state is changed inside the tenant-scoped transaction,
   * authorization is expected to fail, and the fixture is restored
   * before the next scenario.
   */

  await withTenantTransaction(
    TENANT_A,
    async (tx) => {
      await tx.platformRole.update({
        where: {
          roleId: ROLE_ID,
        },
        data: {
          status: "INACTIVE",
        },
      });
    },
  );

  await expectDenied(
    "Inactive role denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_READ",
          productCode: "EDIR",
          domainScope: "EDIR",
        },
      ),
  );

  await withTenantTransaction(
    TENANT_A,
    async (tx) => {
      await tx.platformRole.update({
        where: {
          roleId: ROLE_ID,
        },
        data: {
          status: "ACTIVE",
        },
      });
    },
  );

  await withTenantTransaction(
    TENANT_A,
    async (tx) => {
      await tx.platformRoleAssignment.update({
        where: {
          roleAssignmentId: ASSIGNMENT_ID,
        },
        data: {
          effectiveTo:
            new Date(Date.now() - 60_000),
        },
      });
    },
  );

  await expectDenied(
    "Expired role assignment denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_READ",
          productCode: "EDIR",
          domainScope: "EDIR",
        },
      ),
  );

  await withTenantTransaction(
    TENANT_A,
    async (tx) => {
      await tx.platformRoleAssignment.update({
        where: {
          roleAssignmentId: ASSIGNMENT_ID,
        },
        data: {
          effectiveTo: null,
        },
      });
    },
  );

  await withTenantTransaction(
    TENANT_A,
    async (tx) => {
      await tx.platformTenantAccess.update({
        where: {
          tenantAccessId: TENANT_ACCESS_ID,
        },
        data: {
          accessStatus: "INACTIVE",
        },
      });
    },
  );

  await expectDenied(
    "Inactive tenant access denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_READ",
          productCode: "EDIR",
          domainScope: "EDIR",
        },
      ),
  );

  await withTenantTransaction(
    TENANT_A,
    async (tx) => {
      await tx.platformTenantAccess.update({
        where: {
          tenantAccessId: TENANT_ACCESS_ID,
        },
        data: {
          accessStatus: "ACTIVE",
        },
      });
    },
  );

  const edirProductAccess =
    await withTenantTransaction(
      TENANT_A,
      async (tx) =>
        tx.platformTenantProductAccess.findFirst({
          where: {
            tenantId: TENANT_A,
            productCode: "EDIR",
            enabled: true,
          },
          select: {
            tenantProductAccessId: true,
          },
        }),
    );

  assert(
    edirProductAccess,
    "EDIR product-access fixture not found.",
  );

  await withTenantTransaction(
    TENANT_A,
    async (tx) => {
      await tx.platformTenantProductAccess.update({
        where: {
          tenantProductAccessId:
            edirProductAccess.tenantProductAccessId,
        },
        data: {
          effectiveTo:
            new Date(Date.now() - 60_000),
        },
      });
    },
  );

  await expectDenied(
    "Expired product access denied",
    () =>
      authorizeTenantOperation(
        context,
        {
          permissionCode: "EDIR_MEMBER_READ",
          productCode: "EDIR",
          domainScope: "EDIR",
        },
      ),
  );

  await withTenantTransaction(
    TENANT_A,
    async (tx) => {
      await tx.platformTenantProductAccess.update({
        where: {
          tenantProductAccessId:
            edirProductAccess.tenantProductAccessId,
        },
        data: {
          effectiveTo: null,
        },
      });
    },
  );

  /*
   * Confirm that restoring every state restores authorization.
   * This prevents the negative tests from passing merely because
   * an earlier mutation was accidentally left active.
   */
  const restoredGrant =
    await authorizeTenantOperation(
      context,
      {
        permissionCode: "EDIR_MEMBER_READ",
        productCode: "EDIR",
        domainScope: "EDIR",
      },
    );

  assert(
    restoredGrant.permissionCode ===
      "EDIR_MEMBER_READ",
    "Authorization did not recover after state restoration.",
  );

  console.log(
    "[PASS] Authorization restored after revocation/expiry state tests.",
  );
  const outsideContext =
    await prisma.platformRoleAssignment.findMany({
      where: {
        tenantId: TENANT_A,
      },
      select: {
        roleAssignmentId: true,
      },
    });

  assert(
    outsideContext.length === 0,
    "Restricted role exposed role assignments without tenant context.",
  );

  console.log(
    "[PASS] No role assignments visible without tenant context.",
  );

  await withTenantTransaction(
    TENANT_A,
    async (tx) => {
      const rows =
        await tx.platformRoleAssignment.findMany({
          where: {
            tenantId: TENANT_A,
          },
          select: {
            roleAssignmentId: true,
          },
        });

      assert(
        rows.length >= 1,
        "Tenant A authorization fixtures were not visible inside context.",
      );
    },
  );

  const afterTransaction =
    await prisma.platformRoleAssignment.findMany({
      where: {
        tenantId: TENANT_A,
      },
      select: {
        roleAssignmentId: true,
      },
    });

  assert(
    afterTransaction.length === 0,
    "Tenant context leaked after authorization transaction.",
  );

  console.log(
    "[PASS] Tenant context does not leak after authorization transaction.",
  );

  console.log("");
  console.log(
    "==================================================",
  );
  console.log(
    " STAGE 22.7D AUTHORIZATION SECURITY PASS",
  );
  console.log(
    "==================================================",
  );
}

main()
  .finally(async () => {
    await disconnectDatabase();
  });
