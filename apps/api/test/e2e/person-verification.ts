import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { auth } from "@biquedir/auth";
import { AppModule } from "../../src/app.module.js";
import {
  prisma,
  Prisma,
  withTenantTransaction,
  disconnectDatabase,
  type TenantTransaction,
} from "@biquedir/database";
import { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";

async function main() {
  const fixture = await createWorkspaceFixtures();
  const authIds: string[] = [],
    tenants: string[] = [];
  const app = await NestFactory.create(AppModule, {
    logger: false,
    bodyParser: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const base = `${await app.getUrl()}/api/platform/tenants`;
    async function identity() {
      const email = `p06-${randomUUID()}@example.test`,
        password = `P06-${randomUUID()}!`;
      const result = await auth.api.signUpEmail({
        body: { email, password, name: "Person verification" },
      });
      authIds.push(result.user.id);
      const response = await auth.api.signInEmail({
        body: { email, password },
        asResponse: true,
      });
      const cookie = response.headers
        .getSetCookie()
        .map((value) => value.split(";")[0])
        .join("; ");
      assert(cookie);
      return { id: result.user.id, cookie };
    }
    const a = await identity(),
      b = await identity(),
      c = await identity(),
      missing = await identity();
    const ua = await fixture.user(a.id),
      ub = await fixture.user(b.id),
      uc = await fixture.user(c.id);
    const ta = await fixture.tenant(),
      tb = await fixture.tenant();
    tenants.push(ta, tb);
    const aa = await fixture.access(ua, ta),
      ab = await fixture.access(ub, tb),
      ac = await fixture.access(uc, ta);
    async function grant(
      user: string,
      tenant: string,
      access: string,
      permission: string,
    ) {
      const result = await fixture.grant(user, permission, tenant, access);
      await fixture.scope(tenant, async () => {
        await fixture.admin.query(
          "UPDATE platform.role SET domain_scope='SHARED' WHERE role_id=$1",
          [result.role],
        );
        await fixture.admin.query(
          "UPDATE platform.role_assignment SET domain_scope='SHARED' WHERE role_id=$1",
          [result.role],
        );
      });
      return result;
    }
    async function request(
      tenant: string,
      path: string,
      method = "GET",
      body?: unknown,
      cookie = a.cookie,
    ) {
      return fetch(`${base}/${tenant}/persons${path}`, {
        method,
        headers: {
          cookie,
          "content-type": "application/json",
          "x-user-id": b.id,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    }
    async function expect(
      tenant: string,
      path: string,
      method: string,
      body: unknown,
      status: number,
      cookie = a.cookie,
    ) {
      const response = await request(tenant, path, method, body, cookie);
      assert.equal(
        response.status,
        status,
        `${method} Person request expected ${status}`,
      );
      assert.equal(response.headers.get("cache-control"), "no-store");
      return response.json();
    }
    const basic = {
      givenName: "  Shared Name  ",
      fatherName: "Family",
      phone: "+251900000000",
      email: "shared@example.test",
    };
    await expect(ta, "", "POST", basic, 401, "");
    await expect(ta, "/lookup", "POST", { name: "Shared" }, 401, "");
    await expect(ta, `/${randomUUID()}`, "GET", undefined, 401, "");
    await expect(ta, "", "POST", basic, 403, missing.cookie);
    await expect(ta, "", "POST", basic, 403);
    // Workspace entry and platform authority do not confer Person permissions.
    await fixture.entitlement(ta, "EDIR");
    await fixture.entitlement(ta, "EQUB");
    await fixture.grant(uc, "EDIR_WORKSPACE_ACCESS", ta, ac);
    await fixture.grant(uc, "EQUB_WORKSPACE_ACCESS", ta, ac);
    await fixture.grant(uc, "PLATFORM_ACCESS");
    await expect(ta, "", "POST", basic, 403, c.cookie);
    await expect(ta, "/lookup", "POST", { name: "Shared" }, 403, c.cookie);
    const readA = await grant(ua, ta, aa, "PERSON_READ"),
      createA = await grant(ua, ta, aa, "PERSON_CREATE");
    await grant(ub, tb, ab, "PERSON_READ");
    await grant(ub, tb, ab, "PERSON_CREATE");
    const createOnly = await grant(uc, ta, ac, "PERSON_CREATE");
    await expect(ta, "/lookup", "POST", { name: "Shared" }, 403, c.cookie);
    async function counts(tenant: string) {
      return withTenantTransaction(tenant, async (tx) => ({
        persons: await tx.platformPerson.count(),
        audits: await tx.auditAuditEvent.count(),
        memberships: await tx.edirMembership.count(),
        participations: await tx.equbCycleParticipation.count(),
        trust: await tx.auditTrustEvent.count(),
        links: await tx.platformTenantAccess.count({
          where: { personId: { not: null } },
        }),
      }));
    }
    const before = await counts(ta);
    const authCount = await prisma.authUser.count(),
      platformCount = await prisma.platformUserAccount.count();
    // Person authority is neutral: no product entitlement is needed for a tenant-only Person operation.
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant SET lifecycle_status='SUSPENDED' WHERE tenant_id=$1",
        [ta],
      );
    });
    const first = await expect(ta, "", "POST", basic, 201);
    assert.equal(first.givenName, "Shared Name");
    assert.equal(first.status, "ACTIVE");
    assert(
      !("tenantAccessId" in first) &&
        !("tenantId" in first) &&
        !("actorUserId" in first),
    );
    assert.equal(
      (await expect(ta, `/${first.personId}`, "GET", undefined, 200)).personId,
      first.personId,
    );
    await expect(tb, `/${first.personId}`, "GET", undefined, 403);
    await expect(tb, `/${first.personId}`, "GET", undefined, 404, b.cookie);
    await expect(ta, `/${randomUUID()}`, "GET", undefined, 404);
    await expect(ta, "/invalid-id", "GET", undefined, 400);
    assert.notEqual(
      (await expect(ta, "", "POST", basic, 201)).personId,
      first.personId,
    ); // shared names/contacts permitted
    const strong = {
      ...basic,
      identityType: " Document ",
      identityValue: " AbC-123 ",
    };
    const identified = await expect(ta, "", "POST", strong, 201);
    assert.equal(identified.identityType, "Document");
    assert.equal(identified.identityValue, "AbC-123");
    await expect(
      ta,
      "",
      "POST",
      { ...strong, identityType: "Document", identityValue: "AbC-123" },
      409,
    );
    await expect(tb, "", "POST", strong, 201, b.cookie); // same identifier in another tenant
    await expect(ta, "", "POST", { ...strong, identityValue: "abc-123" }, 201); // preserve case
    const race = {
      ...basic,
      identityType: "Concurrent",
      identityValue: randomUUID(),
    };
    const responses = await Promise.all([
      request(ta, "", "POST", race),
      request(ta, "", "POST", {
        ...race,
        identityValue: ` ${race.identityValue} `,
      }),
    ]);
    assert.deepEqual(responses.map((row) => row.status).sort(), [201, 409]);
    let candidates = await expect(
      ta,
      "/lookup",
      "POST",
      { name: "Shared", limit: 1 },
      200,
    );
    assert.equal(candidates.candidates.length, 1);
    assert.equal(candidates.hasMore, true);
    assert.deepEqual(Object.keys(candidates.candidates[0]).sort(), [
      "fatherName",
      "givenName",
      "personId",
    ]);
    for (const criteria of [
      { phone: basic.phone },
      { email: "SHARED@example.test" },
      { identityType: " Document ", identityValue: " AbC-123 " },
    ]) {
      candidates = await expect(ta, "/lookup", "POST", criteria, 200);
      assert(candidates.candidates.length > 0);
      if ("identityType" in criteria)
        assert.deepEqual(
          candidates.candidates.map(
            (row: { personId: string }) => row.personId,
          ),
          [identified.personId],
        );
    }
    assert.equal(
      (await expect(ta, "/lookup", "POST", { name: "%%" }, 200)).candidates
        .length,
      0,
    );
    const invalidCreates = [
      {},
      { givenName: " " },
      { ...basic, givenName: "x".repeat(201) },
      { ...basic, email: "invalid" },
      { ...basic, identityType: "Type" },
      { ...basic, identityValue: "ID" },
      { ...basic, identityType: " ", identityValue: "ID" },
      { ...basic, identityType: "Type", identityValue: "\tID" },
    ];
    for (const key of [
      "tenantId",
      "tenant_id",
      "personId",
      "status",
      "createdAt",
      "updatedAt",
      "actorUserId",
      "authUserId",
      "membership",
      "participation",
      "role",
      "permissionCode",
    ])
      invalidCreates.push({ ...basic, [key]: "forged" });
    for (const body of invalidCreates) await expect(ta, "", "POST", body, 400);
    for (const body of [
      {},
      { name: "x" },
      { name: "Shared", limit: 21 },
      { name: "Shared", limit: 0 },
      { identityType: "Document" },
      { phone: basic.phone, tenantId: tb },
    ])
      await expect(ta, "/lookup", "POST", body, 400);
    const malformed = await fetch(`${base}/${ta}/persons`, {
      method: "POST",
      headers: { cookie: a.cookie, "content-type": "application/json" },
      body: "{",
    });
    assert.equal(malformed.status, 400);
    const oversized = await request(ta, "", "POST", {
      givenName: "x".repeat(17000),
    });
    assert.equal(oversized.status, 400);
    const audits = await withTenantTransaction(ta, (tx) =>
      tx.auditAuditEvent.findMany(),
    );
    for (const event of audits) {
      assert.equal(event.actorUserId, ua);
      assert.equal(event.effectiveActorUserId, ua);
      assert.equal(event.domain, "SHARED");
      assert.equal(event.action, "PERSON_CREATED");
      assert.equal(event.resourceType, "PERSON");
      assert(event.correlationId);
      assert.deepEqual(event.contextJson, {});
    }
    assert.equal(audits.length, (await counts(ta)).persons);
    assert.equal(await prisma.authUser.count(), authCount);
    assert.equal(await prisma.platformUserAccount.count(), platformCount);
    const after = await counts(ta);
    for (const key of [
      "memberships",
      "participations",
      "trust",
      "links",
    ] as const)
      assert.equal(after[key], before[key]);
    // Force audit persistence failure inside the real transaction; Person insert must roll back.
    const originalTransaction = prisma.$transaction.bind(prisma);
    try {
      prisma.$transaction = ((
        work: (tx: TenantTransaction) => Promise<unknown>,
      ) =>
        originalTransaction(async (tx) =>
          work(
            new Proxy(tx, {
              get(target, property) {
                if (property === "auditAuditEvent")
                  return new Proxy(target.auditAuditEvent, {
                    get(delegate, field) {
                      if (field === "create")
                        return () => {
                          throw new Error("Controlled audit outage");
                        };
                      return Reflect.get(delegate, field);
                    },
                  });
                return Reflect.get(target, property);
              },
            }),
          ),
        )) as typeof prisma.$transaction;
      await expect(ta, "", "POST", { givenName: "Must roll back" }, 500);
    } finally {
      prisma.$transaction = originalTransaction as typeof prisma.$transaction;
    }
    assert.deepEqual(await counts(ta), after);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
        [createA.role],
      );
    });
    await expect(ta, "", "POST", basic, 403); // read authority cannot create
    await expect(ta, `/${first.personId}`, "GET", undefined, 200);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='ACTIVE' WHERE role_id=$1",
        [createA.role],
      );
    });
    const byC = await expect(
      ta,
      "",
      "POST",
      { givenName: "Create-only identity" },
      201,
      c.cookie,
    );
    const eventC = await withTenantTransaction(ta, (tx) =>
      tx.auditAuditEvent.findFirst({ where: { resourceId: byC.personId } }),
    );
    assert.equal(eventC?.actorUserId, uc); // forged x-user-id never supplies the audit actor
    await expect(ta, `/${first.personId}`, "GET", undefined, 403, c.cookie);
    // ACTIVE lifecycle and effective access/role boundaries must be checked on later requests.
    for (const status of [
      "PROVISIONING",
      "SUSPENDED",
      "DECOMMISSIONING",
      "DECOMMISSIONED",
    ]) {
      await fixture.admin.query(
        "UPDATE platform.tenant SET lifecycle_status=$1 WHERE tenant_id=$2",
        [status, ta],
      );
      await expect(ta, "", "POST", basic, 403);
      await expect(ta, `/${first.personId}`, "GET", undefined, 403);
    }
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='ACTIVE' WHERE tenant_id=$1",
      [ta],
    );
    async function change(sql: string, params: unknown[]) {
      await fixture.scope(ta, async () => {
        await fixture.admin.query(sql, params);
      });
    }
    for (const sql of [
      "UPDATE platform.tenant_access SET access_status='REVOKED' WHERE tenant_access_id=$1",
      "UPDATE platform.tenant_access SET effective_from=now()+interval '1 day' WHERE tenant_access_id=$1",
      "UPDATE platform.tenant_access SET effective_from=now()-interval '2 days',effective_to=now()-interval '1 day' WHERE tenant_access_id=$1",
    ]) {
      await change(sql, [aa]);
      await expect(ta, `/${first.personId}`, "GET", undefined, 403);
      await change(
        "UPDATE platform.tenant_access SET access_status='ACTIVE',effective_from=now()-interval '1 hour',effective_to=NULL WHERE tenant_access_id=$1",
        [aa],
      );
    }
    for (const sql of [
      "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
      "UPDATE platform.role_assignment SET effective_from=now()-interval '2 days',effective_to=now()-interval '1 day' WHERE role_id=$1",
      "UPDATE platform.role_assignment SET domain_scope='EDIR' WHERE role_id=$1",
    ]) {
      await change(sql, [readA.role]);
      await expect(ta, `/${first.personId}`, "GET", undefined, 403);
      await change(
        "UPDATE platform.role SET status='ACTIVE' WHERE role_id=$1",
        [readA.role],
      );
      await change(
        "UPDATE platform.role_assignment SET effective_from=now()-interval '1 hour',effective_to=NULL,domain_scope='SHARED' WHERE role_id=$1",
        [readA.role],
      );
    }
    await fixture.admin.query(
      "UPDATE platform.user_account SET account_status='INACTIVE' WHERE user_id=$1",
      [ua],
    );
    await expect(ta, "/lookup", "POST", { name: "Shared" }, 403);
    await fixture.admin.query(
      "UPDATE platform.user_account SET account_status='ACTIVE' WHERE user_id=$1",
      [ua],
    );
    assert.equal(await prisma.platformPerson.count(), 0);
    assert.equal(await prisma.auditAuditEvent.count(), 0);
    await withTenantTransaction(tb, async (tx) => {
      assert.equal(
        await tx.platformPerson.count({ where: { personId: first.personId } }),
        0,
      );
      assert.equal(
        (
          await tx.platformPerson.updateMany({
            where: { personId: first.personId },
            data: { givenName: "Forbidden" },
          })
        ).count,
        0,
      );
    });
    await assert.rejects(
      withTenantTransaction(tb, (tx) =>
        tx.platformPerson.create({
          data: { tenantId: ta, givenName: "Forbidden" },
        }),
      ),
    );
    // Direct writes cannot bypass normalized uniqueness, even with padded legacy values.
    await assert.rejects(
      withTenantTransaction(ta, (tx) =>
        tx.platformPerson.create({
          data: {
            tenantId: ta,
            givenName: "Duplicate",
            identityType: " Document ",
            identityValue: " AbC-123 ",
          },
        }),
      ),
      (error) =>
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002",
    );
    assert.equal(await prisma.platformPerson.count(), 0);
    console.log(
      "[PASS] Person HTTP security/validation, bounded candidates, normalized concurrent uniqueness, neutral scope, atomic audit rollback, RLS and no account/product side effects.",
    );
  } finally {
    await app.close();
    for (const tenant of tenants)
      await fixture.scope(tenant, async () => {
        await fixture.admin.query(
          "DELETE FROM audit.audit_event WHERE tenant_id=$1",
          [tenant],
        );
        await fixture.admin.query(
          "DELETE FROM platform.person WHERE tenant_id=$1",
          [tenant],
        );
      });
    await fixture.cleanup(authIds);
    await disconnectDatabase();
  }
  console.log("BIQUEDIR PERSON CORE VERIFICATION PASS (fixtures cleaned)");
}
main().catch((error) => {
  console.error(
    error instanceof assert.AssertionError
      ? error.message
      : "Person verification failed (credential/identity details suppressed).",
  );
  process.exitCode = 1;
});
