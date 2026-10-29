import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import {
  auth,
  resolveWorkspaceContexts,
  Authorization,
  Permissions,
  TenantContext,
} from "@biquedir/auth";
import { AppModule } from "../../src/app.module.js";
import { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";
import {
  prisma,
  withPlatformUserDiscoveryTransaction,
  setPlatformUserDiscoveryContext,
  disconnectDatabase,
} from "../../../../packages/database/src/index.ts";

async function main() {
  const fixture = await createWorkspaceFixtures();
  const ids: string[] = [];
  const app = await NestFactory.create(AppModule, {
    logger: false,
    bodyParser: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const url = `${await app.getUrl()}/api/platform/workspace-resolution`;
    assert.equal((await fetch(url)).status, 401);
    async function identity() {
      const email = `p02b1-${randomUUID()}@example.test`,
        password = `P02B1-${randomUUID()}!`;
      const created = await auth.api.signUpEmail({
        body: { name: "P02-B1 test", email, password },
      });
      ids.push(created.user.id);
      const response = await auth.api.signInEmail({
        body: { email, password },
        asResponse: true,
      });
      const cookie = response.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      assert(cookie);
      return { id: created.user.id, cookie };
    }
    const a = await identity(),
      b = await identity();
    async function get(cookie = a.cookie, extra = "") {
      const response = await fetch(url + extra, {
        headers: { cookie, "x-user-id": b.id, "x-tenant-id": randomUUID() },
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      return response.json();
    }
    assert.deepEqual(await get(), {
      state: "NO_ACCESS",
      platformAvailable: false,
      tenants: [],
    });
    const originalLookup = prisma.platformUserAccount.findUnique;
    try {
      prisma.platformUserAccount.findUnique = (() => {
        throw new Error("Verification service outage");
      }) as typeof originalLookup;
      assert.equal(
        (await fetch(url, { headers: { cookie: a.cookie } })).status,
        500,
      );
    } finally {
      prisma.platformUserAccount.findUnique = originalLookup;
    }
    const userA = await fixture.user(a.id),
      userB = await fixture.user(b.id);
    assert.equal((await get()).state, "NO_ACCESS");
    await fixture.admin.query(
      "UPDATE platform.user_account SET account_status='INACTIVE' WHERE user_id=$1",
      [userA],
    );
    assert.equal((await get()).state, "NO_ACCESS");
    await fixture.admin.query(
      "UPDATE platform.user_account SET account_status='ACTIVE' WHERE user_id=$1",
      [userA],
    );
    const tenantA = await fixture.tenant(),
      tenantB = await fixture.tenant();
    const accessA = await fixture.access(userA, tenantA),
      accessB = await fixture.access(userB, tenantB);
    await fixture.entitlement(tenantA, "EDIR");
    await fixture.entitlement(tenantB, "EQUB");
    assert.equal((await get()).state, "NO_ACCESS"); // entitlement alone
    const edir = await fixture.grant(
      userA,
      "EDIR_WORKSPACE_ACCESS",
      tenantA,
      accessA,
    );
    await fixture.grant(userB, "EQUB_WORKSPACE_ACCESS", tenantB, accessB);
    let result = await get(
      a.cookie,
      `?userId=${b.id}&tenantId=${tenantB}&product=EQUB`,
    );
    assert.equal(result.state, "SINGLE_TENANT_SINGLE_PRODUCT");
    assert.deepEqual(result.tenants, [
      {
        tenantId: tenantA,
        name: `Private tenant ${tenantA}`,
        products: ["EDIR"],
      },
    ]);
    assert(!JSON.stringify(result).includes(tenantB));
    assert.deepEqual((await get(b.cookie)).tenants[0].products, ["EQUB"]);
    await fixture.grant(userA, "EQUB_WORKSPACE_ACCESS", tenantA, accessA);
    assert.deepEqual((await get()).tenants[0].products, ["EDIR"]); // permission without entitlement
    await fixture.entitlement(tenantA, "EQUB");
    assert.equal((await get()).state, "SINGLE_TENANT_MULTIPLE_PRODUCTS");
    for (const status of [
      "PROVISIONING",
      "SUSPENDED",
      "DECOMMISSIONING",
      "DECOMMISSIONED",
    ]) {
      await fixture.admin.query(
        "UPDATE platform.tenant SET lifecycle_status=$1 WHERE tenant_id=$2",
        [status, tenantA],
      );
      assert.equal((await get()).state, "NO_ACCESS");
    }
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='ACTIVE' WHERE tenant_id=$1",
      [tenantA],
    );
    async function change(sql: string, params: unknown[]) {
      await fixture.scope(tenantA, async () => {
        await fixture.admin.query(sql, params);
      });
    }
    for (const sql of [
      "UPDATE platform.tenant_access SET access_status='REVOKED' WHERE tenant_access_id=$1",
      "UPDATE platform.tenant_access SET effective_from=now()+interval '1 day' WHERE tenant_access_id=$1",
      "UPDATE platform.tenant_access SET effective_to=now()-interval '1 hour',effective_from=now()-interval '1 day' WHERE tenant_access_id=$1",
    ]) {
      await change(sql, [accessA]);
      assert.equal((await get()).state, "NO_ACCESS");
      await change(
        "UPDATE platform.tenant_access SET access_status='ACTIVE',effective_from=now()-interval '1 hour',effective_to=NULL WHERE tenant_access_id=$1",
        [accessA],
      );
    }
    await change(
      "UPDATE platform.tenant_product_access SET enabled=false WHERE tenant_id=$1",
      [tenantA],
    );
    assert.equal((await get()).state, "NO_ACCESS");
    await change(
      "UPDATE platform.tenant_product_access SET enabled=true,effective_from=now()-interval '2 days',effective_to=now()-interval '1 day' WHERE tenant_id=$1",
      [tenantA],
    );
    assert.equal((await get()).state, "NO_ACCESS");
    await change(
      "UPDATE platform.tenant_product_access SET effective_from=now()-interval '1 hour',effective_to=NULL WHERE tenant_id=$1",
      [tenantA],
    );
    const accessAB = await fixture.access(userA, tenantB);
    await fixture.grant(userA, "EQUB_WORKSPACE_ACCESS", tenantB, accessAB);
    assert.equal((await get()).state, "MULTIPLE_TENANTS");
    const p = await identity(),
      platformUser = await fixture.user(p.id);
    const global = await fixture.grant(platformUser, "PLATFORM_ACCESS");
    assert.deepEqual(await get(p.cookie), {
      state: "PLATFORM_ONLY",
      platformAvailable: true,
      tenants: [],
    });
    await fixture.grant(userA, "PLATFORM_ACCESS");
    assert.equal((await get()).state, "MIXED_PLATFORM_AND_TENANT");
    for (const sql of [
      "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
      "UPDATE platform.role_assignment SET effective_from=now()+interval '1 day' WHERE role_id=$1",
      "UPDATE platform.role_assignment SET effective_from=now()-interval '2 days',effective_to=now()-interval '1 day' WHERE role_id=$1",
      "UPDATE platform.role_assignment SET domain_scope='EDIR' WHERE role_id=$1",
      "UPDATE platform.role_assignment SET resource_type='tenant',resource_id=$2 WHERE role_id=$1",
    ]) {
      await fixture.admin.query(
        sql,
        sql.includes("$2") ? [global.role, tenantA] : [global.role],
      );
      assert.equal((await get(p.cookie)).state, "NO_ACCESS");
      await fixture.admin.query(
        "UPDATE platform.role SET status='ACTIVE' WHERE role_id=$1",
        [global.role],
      );
      await fixture.admin.query(
        "UPDATE platform.role_assignment SET effective_from=now()-interval '1 hour',effective_to=NULL,domain_scope='PLATFORM',resource_type=NULL,resource_id=NULL WHERE role_id=$1",
        [global.role],
      );
    }
    await fixture.admin.query(
      "DELETE FROM platform.role_permission WHERE role_id=$1",
      [global.role],
    );
    assert.equal((await get(p.cookie)).state, "NO_ACCESS"); // role ownership/name alone
    await withPlatformUserDiscoveryTransaction(platformUser, async (tx) => {
      const assignments = await tx.platformRoleAssignment.findMany();
      assert.equal(assignments.length, 1);
      assert(
        assignments.every(
          (row) =>
            row.userId === platformUser &&
            row.tenantId === null &&
            row.tenantAccessId === null,
        ),
      );
      assert.equal(await tx.platformTenantAccess.count(), 0);
      assert.equal(await tx.platformTenantProductAccess.count(), 0);
      assert.equal(await tx.platformPerson.count(), 0);
      const visibleRoles = await tx.platformRole.findMany();
      assert.deepEqual(
        visibleRoles.map((row) => row.roleId),
        [global.role],
      );
    });
    await prisma.$transaction(async (tx) => {
      await setPlatformUserDiscoveryContext(tx, platformUser);
      assert.equal(
        (
          await tx.platformRoleAssignment.updateMany({
            where: { roleAssignmentId: global.assignment },
            data: { domainScope: "EDIR" },
          })
        ).count,
        0,
      );
      assert.equal(
        (
          await tx.platformRoleAssignment.deleteMany({
            where: { roleAssignmentId: global.assignment },
          })
        ).count,
        0,
      );
      assert.equal(
        (
          await tx.platformRole.updateMany({
            where: { roleId: global.role },
            data: { status: "INACTIVE" },
          })
        ).count,
        0,
      );
      assert.equal(
        (await tx.platformRole.deleteMany({ where: { roleId: global.role } }))
          .count,
        0,
      );
    });
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await setPlatformUserDiscoveryContext(tx, platformUser);
        await tx.platformRoleAssignment.create({
          data: { userId: platformUser, roleId: global.role },
        });
      }),
    );
    assert.equal(await prisma.platformRoleAssignment.count(), 0);
    // Discovery is not a reusable authorization grant.
    const context = await TenantContext.resolveAuthenticatedTenantContext(
      a.id,
      tenantA,
    );
    await change(
      "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
      [edir.role],
    );
    await assert.rejects(
      Authorization.authorizeTenantOperation(context, {
        permissionCode: "EDIR_WORKSPACE_ACCESS",
        productCode: "EDIR",
        domainScope: "EDIR",
      }),
      Permissions.AuthorizationDeniedError,
    );
    const now = new Date();
    await change(
      "UPDATE platform.tenant_access SET effective_to=$1,effective_from=$2 WHERE tenant_access_id=$3",
      [now, new Date(now.getTime() - 1000), accessA],
    );
    assert(
      !(await resolveWorkspaceContexts(a.id, now)).tenants.some(
        (row) => row.tenantId === tenantA,
      ),
    );
    console.log(
      "[PASS] Authenticated HTTP states; forged identifiers ignored; bridge, lifecycle, access, entitlement and entry gates; platform isolation; reauthorization and context cleanup.",
    );
  } finally {
    await app.close();
    await fixture.cleanup(ids);
    await disconnectDatabase();
  }
  console.log(
    "BIQUEDIR WORKSPACE RESOLUTION VERIFICATION PASS (fixtures cleaned)",
  );
}
main().catch((error) => {
  console.error(
    error instanceof assert.AssertionError
      ? error.message
      : "Workspace resolution verification failed (credential details suppressed).",
  );
  process.exitCode = 1;
});
