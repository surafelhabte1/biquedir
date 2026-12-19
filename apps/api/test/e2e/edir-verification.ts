import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { NestFactory } from "@nestjs/core";
import { auth } from "@biquedir/auth";
import {
  prisma,
  withTenantTransaction,
  disconnectDatabase,
} from "@biquedir/database";
import { AppModule } from "../../src/app.module.js";
import { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";
import { verifyFamily } from "./edir-family-checks.js";
import { verifyBylaws } from "./edir-bylaw-checks.js";

async function main() {
  const manual = process.argv.includes("--manual");
  if (manual && !process.stdin.isTTY)
    throw new Error("Manual fixtures require an interactive terminal.");
  if (
    manual &&
    (!process.env.BIQUEDIR_FIXTURE_PASSWORD ||
      process.env.BIQUEDIR_FIXTURE_PASSWORD.length < 12)
  )
    throw new Error("Local fixture password required.");
  if (
    manual &&
    [process.env.DIRECT_URL, process.env.DATABASE_URL].some(
      (value) =>
        !value ||
        !["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname),
    )
  )
    throw new Error("Manual fixtures require local database connections.");
  const fixture = await createWorkspaceFixtures();
  const authIds: string[] = [],
    tenants: string[] = [];
  const app = await NestFactory.create(AppModule, {
    logger: false,
    bodyParser: false,
  });
  try {
    await app.listen(0, "127.0.0.1");
    const base = await app.getUrl();
    async function identity(label: string) {
      const email = `edir-${label}-${randomUUID()}@example.test`,
        password =
          process.env.BIQUEDIR_FIXTURE_PASSWORD ?? `Edir-${randomUUID()}!`;
      const value = await auth.api.signUpEmail({
        body: { email, password, name: "Local EDIR fixture" },
      });
      authIds.push(value.user.id);
      const response = await auth.api.signInEmail({
        body: { email, password },
        asResponse: true,
      });
      return {
        id: value.user.id,
        email,
        cookie: response.headers
          .getSetCookie()
          .map((c) => c.split(";")[0])
          .join("; "),
      };
    }
    const a = await identity("admin"),
      b = await identity("other"),
      c = await identity("entry"),
      missing = await identity("unlinked");
    const ua = await fixture.user(a.id),
      ub = await fixture.user(b.id),
      uc = await fixture.user(c.id);
    const ta = await fixture.tenant(),
      tb = await fixture.tenant();
    tenants.push(ta, tb);
    const aa = await fixture.access(ua, ta),
      ab = await fixture.access(ub, tb),
      ac = await fixture.access(uc, ta);
    await fixture.entitlement(ta, "EDIR");
    await fixture.entitlement(tb, "EDIR");
    await fixture.entitlement(ta, "EQUB");
    await fixture.grant(ua, "EDIR_WORKSPACE_ACCESS", ta, aa);
    await fixture.grant(ub, "EDIR_WORKSPACE_ACCESS", tb, ab);
    await fixture.grant(uc, "EDIR_WORKSPACE_ACCESS", ta, ac);
    await fixture.grant(uc, "EQUB_WORKSPACE_ACCESS", ta, ac);
    await fixture.grant(uc, "PLATFORM_ACCESS");
    async function call(
      path: string,
      method = "GET",
      body?: unknown,
      cookie = a.cookie,
      status = 200,
    ) {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: {
          cookie,
          "content-type": "application/json",
          "x-user-id": b.id,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      assert.equal(
        response.status,
        status,
        `${method} ${path} expected ${status}`,
      );
      assert.equal(response.headers.get("cache-control"), "no-store");
      return response.json();
    }
    const path = (tenant = ta) => `/api/edir/tenants/${tenant}/workspaces`;
    await call(`${path()}/available-actions`, "GET", undefined, "", 401);
    const entryActions = await call(
      `${path()}/available-actions`,
      "GET",
      undefined,
      c.cookie,
    );
    assert(Object.values(entryActions).every((value) => value === false));
    await call(
      `${path(tb)}/available-actions`,
      "GET",
      undefined,
      a.cookie,
      403,
    );
    await call(
      `${path()}/available-actions?unexpected=1`,
      "GET",
      undefined,
      a.cookie,
      400,
    );
    await call(path(), "GET", undefined, "", 401);
    await call(path(), "POST", { name: "Local Edir" }, "", 401);
    await call(path(), "GET", undefined, missing.cookie, 403);
    await call(path(), "GET", undefined, a.cookie, 403);
    await call(path(), "POST", { name: "Local Edir" }, c.cookie, 403);
    const grants: Record<string, { role: string; assignment: string }> = {};
    for (const [user, tenant, access] of [
      [ua, ta, aa],
      [ub, tb, ab],
    ]) {
      for (const permission of [
        "EDIR_WORKSPACE_READ",
        "EDIR_WORKSPACE_CREATE",
        "EDIR_RULES_CONFIGURE",
        "EDIR_MEMBERSHIP_READ",
        "EDIR_MEMBERSHIP_CREATE",
        "EDIR_FAMILY_READ",
        "EDIR_FAMILY_MANAGE",
        "EDIR_BYLAW_READ",
        "EDIR_BYLAW_MANAGE",
        "PERSON_READ",
        "PERSON_CREATE",
      ]) {
        const grant = await fixture.grant(user!, permission, tenant!, access!);
        if (user === ua) grants[permission] = grant;
        if (permission.startsWith("PERSON"))
          await fixture.scope(tenant!, async () => {
            await fixture.admin.query(
              "UPDATE platform.role SET domain_scope='SHARED' WHERE role_id=$1",
              [grant.role],
            );
            await fixture.admin.query(
              "UPDATE platform.role_assignment SET domain_scope='SHARED' WHERE role_id=$1",
              [grant.role],
            );
          });
      }
    }
    if (manual) {
      console.log(
        `Local EDIR administrator: ${a.email}\nTenant: ${ta}\nEDIR route: /workspace/${ta}/edir\nOther tenant administrator: ${b.email}\nOther tenant: ${tb}\nEntry-only identity (no operation grants): ${c.email}`,
      );
      const readline = createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      try {
        await readline.question(
          "Keep this terminal open during browser acceptance. Press Enter afterward to remove all controlled fixture data. ",
        );
      } finally {
        readline.close();
      }
      return;
    }
    console.log("[CHECK] EDIR fixtures and permission separation established.");
    const ws = await call(
      path(),
      "POST",
      { name: " First Edir " },
      a.cookie,
      201,
    );
    const chairpersonRole = await fixture.chairperson(ua, ta, aa);
    const available = await call(
      `${path()}/available-actions?workspaceId=${ws.workspaceId}`,
    );
    assert.equal(available.establish, false);
    assert(
      Object.entries(available)
        .filter(([key]) => key !== "establish")
        .every(([, value]) => value === true),
    );
    assert(
      Object.values(available).every((value) => typeof value === "boolean"),
    );
    assert.equal(ws.status, "SETUP");
    assert.equal(ws.name, "First Edir");
    const other = await call(
      path(tb),
      "POST",
      { name: "Other Edir" },
      b.cookie,
      201,
    );
    await call(path(), "POST", { name: "Manual bypass" }, a.cookie, 409);
    await call(
      path(),
      "POST",
      { name: "Forged capacity", edirWorkspaceCapacity: 99 },
      a.cookie,
      400,
    );
    await call(path());
    // Changes never destroy existing workspaces or remove product entry.
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant SET edir_workspace_capacity=0 WHERE tenant_id=$1",
        [ta],
      );
    });
    await call(path(), "POST", { name: "Zero capacity" }, a.cookie, 409);
    await call(path());
    await call(`/api/platform/context/tenant/${ta}/EDIR`);
    await call(
      `/api/platform/context/tenant/${ta}/EQUB`,
      "GET",
      undefined,
      c.cookie,
    );
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant SET edir_workspace_capacity=2 WHERE tenant_id=$1",
        [ta],
      );
    });
    assert.equal((await call(`${path()}/available-actions`)).establish, true);
    assert.equal(
      (await call(`${path(tb)}/available-actions`, "GET", undefined, b.cookie))
        .establish,
      false,
    );
    await assert.rejects(
      fixture.scope(ta, async () => {
        await fixture.admin.query(
          "UPDATE platform.tenant SET edir_workspace_capacity=-1 WHERE tenant_id=$1",
          [ta],
        );
      }),
    );
    await assert.rejects(
      fixture.scope(ta, async () => {
        await fixture.admin.query(
          "UPDATE platform.tenant SET edir_workspace_capacity=1 WHERE tenant_id=$1",
          [ta],
        );
      }),
    );
    console.log(
      "[CHECK] Default capacity, exhaustion/manual bypass, zero capacity/read preservation, tenant independence, EQUB entry and quantity constraints passed.",
    );
    await call(
      `${path()}/available-actions?workspaceId=${other.workspaceId}`,
      "GET",
      undefined,
      a.cookie,
      404,
    );
    await call(path(tb), "GET", undefined, a.cookie, 403);
    const personPath = `/api/platform/tenants/${ta}/persons`;
    const person = await call(
      personPath,
      "POST",
      { givenName: "First", phone: "+251900000001" },
      a.cookie,
      201,
    );
    const otherPerson = await call(
      `/api/platform/tenants/${tb}/persons`,
      "POST",
      { givenName: "Other" },
      b.cookie,
      201,
    );
    const today = new Date().toISOString().slice(0, 10);
    const memberInput = { userId: person.userId, joinDate: today };
    const members = `${path()}/${ws.workspaceId}/memberships`,
      rules = `${path()}/${ws.workspaceId}/rules`;
    await call(members, "POST", memberInput, a.cookie, 409);
    await call(rules, "POST", { effectiveDate: "2999-01-01" }, a.cookie, 400);
    await call(
      rules,
      "POST",
      { effectiveDate: today, contributions: 50 },
      a.cookie,
      400,
    );
    const configurations = await Promise.all(
      [1, 2].map(() =>
        fetch(`${base}${rules}`, {
          method: "POST",
          headers: { cookie: a.cookie, "content-type": "application/json" },
          body: JSON.stringify({ effectiveDate: today }),
        }),
      ),
    );
    assert.deepEqual(configurations.map((r) => r.status).sort(), [201, 409]);
    const rule = await configurations.find((r) => r.status === 201)!.json();
    assert.equal(rule.version, 1);
    assert.equal(rule.payload.membership.initialStatus, "ACTIVE");
    assert.equal(
      rule.payload.membership.memberNumberAssignment,
      "SYSTEM_SEQUENTIAL",
    );
    await call(rules, "POST", { effectiveDate: today }, a.cookie, 409);
    await call(
      members,
      "POST",
      { ...memberInput, joinDate: "2000-01-01" },
      a.cookie,
      409,
    );
    await call(
      members,
      "POST",
      { ...memberInput, joinDate: "2999-01-01" },
      a.cookie,
      400,
    );
    await call(
      members,
      "POST",
      { ...memberInput, userId: otherPerson.userId },
      a.cookie,
      404,
    );
    await call(
      `${path()}/${other.workspaceId}/memberships`,
      "POST",
      memberInput,
      a.cookie,
      404,
    );
    for (const body of [
      { ...memberInput, tenantId: tb },
      { ...memberInput, status: "ACTIVE" },
      { ...memberInput, category: "invented" },
      { ...memberInput, memberNumber: "" },
      { ...memberInput, memberNumber: "9000" },
      { ...memberInput, memberNumber: 9000 },
      { ...memberInput, userId: "invalid" },
      { ...memberInput, joinDate: "2026-02-30" },
    ])
      await call(members, "POST", body, a.cookie, 400);
    const registered = await call(members, "POST", memberInput, a.cookie, 201);
    assert.equal(registered.userId, person.userId);
    assert.equal(registered.memberNumber, "1");
    assert.equal(registered.status, "ACTIVE");
    assert.equal(registered.person.givenName, "First");
    assert(!("phone" in registered));
    const workspacePeopleLookup =
      `/api/platform/tenants/${ta}/persons/lookup?workspaceId=${ws.workspaceId}`;
    const workspaceMemberLookup = await call(
      workspacePeopleLookup,
      "POST",
      { phone: person.phone },
      a.cookie,
      200,
    );
    assert.equal(
      workspaceMemberLookup.candidates[0]?.userId,
      person.userId,
    );
    const availablePeopleLookup = await call(
      `${workspacePeopleLookup}&excludeWorkspaceId=${ws.workspaceId}`,
      "POST",
      { phone: person.phone },
      a.cookie,
      200,
    );
    assert.deepEqual(availablePeopleLookup.candidates, []);
    await call(`${members}/${registered.membershipId}`);
    assert.equal(
      (await call(`${members}/${registered.membershipId}`)).memberNumber,
      "1",
    );
    for (const method of ["PATCH", "DELETE"]) {
      const deniedMutation = await fetch(
        `${base}${members}/${registered.membershipId}`,
        {
          method,
          headers: { cookie: a.cookie, "content-type": "application/json" },
          ...(method === "PATCH"
            ? {
                body: JSON.stringify({
                  memberNumber: "9000",
                  status: "EXITED",
                }),
              }
            : {}),
        },
      );
      assert.equal(deniedMutation.status, 404);
    }
    assert.equal(
      (await call(`${members}/${registered.membershipId}`)).memberNumber,
      "1",
    );
    await call(members, "POST", memberInput, a.cookie, 409);
    const second = await call(
      personPath,
      "POST",
      { givenName: "Second" },
      a.cookie,
      201,
    );
    const race = await Promise.all(
      [1, 2].map(() =>
        fetch(`${base}${members}`, {
          method: "POST",
          headers: { cookie: a.cookie, "content-type": "application/json" },
          body: JSON.stringify({ ...memberInput, userId: second.userId }),
        }),
      ),
    );
    assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
    assert.equal(
      (await race.find((r) => r.status === 201)!.json()).memberNumber,
      "2",
    );
    const page = await call(`${members}?limit=1`);
    assert.equal(page.memberships.length, 1);
    assert.equal(page.hasMore, true);
    const numberedPage = await call(`${members}?page=1&limit=1`);
    assert.equal(numberedPage.page, 1);
    assert.equal(numberedPage.pageSize, 1);
    assert.equal(numberedPage.totalCount, 2);
    assert.equal(numberedPage.memberships.length, 1);
    const searchedMembers = await call(
      `${members}?page=1&limit=20&search=Second`,
    );
    assert.equal(searchedMembers.totalCount, 1);
    assert.equal(searchedMembers.memberships[0].memberNumber, "2");
    const inactiveMembers = await call(
      `${members}?page=1&limit=20&status=INACTIVE`,
    );
    assert.equal(inactiveMembers.totalCount, 0);
    assert.equal(inactiveMembers.memberships.length, 0);
    const page2 = await call(`${members}?limit=1&after=${page.nextCursor}`);
    assert.equal(page2.memberships.length, 1);
    assert.notEqual(
      page2.memberships[0].membershipId,
      page.memberships[0].membershipId,
    );
    for (const suffix of [
      "?limit=21",
      "?page=0",
      "?status=UNKNOWN",
      "?unexpected=1",
      "?after=wrong",
    ])
      await call(`${members}${suffix}`, "GET", undefined, a.cookie, 400);
    await call(`${members}/${randomUUID()}`, "GET", undefined, a.cookie, 404);
    await call(members, "GET", undefined, "", 401);
    await call(members, "POST", memberInput, "", 401);
    await call(rules, "POST", { effectiveDate: today }, "", 401);
    await call(members, "GET", undefined, c.cookie, 403);
    await call(members, "POST", memberInput, c.cookie, 403);
    console.log(
      "[CHECK] Setup/configuration, registration and bounded HTTP checks complete.",
    );
    await fixture.admin.query(
      "UPDATE platform.user_account SET account_status='INACTIVE' WHERE user_id=$1",
      [ua],
    );
    await call(path(), "GET", undefined, a.cookie, 403);
    await fixture.admin.query(
      "UPDATE platform.user_account SET account_status='ACTIVE' WHERE user_id=$1",
      [ua],
    );
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant_access SET access_status='REVOKED' WHERE tenant_access_id=$1",
        [aa],
      );
    });
    await call(path(), "GET", undefined, a.cookie, 403);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant_access SET access_status='ACTIVE' WHERE tenant_access_id=$1",
        [aa],
      );
      await fixture.admin.query(
        "UPDATE platform.tenant SET lifecycle_status='SUSPENDED' WHERE tenant_id=$1",
        [ta],
      );
    });
    await call(path(), "GET", undefined, a.cookie, 403);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant SET lifecycle_status='ACTIVE' WHERE tenant_id=$1",
        [ta],
      );
    });
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='SUSPENDED' WHERE tenant_id=$1",
      [ta],
    );
    await call(path(), "GET", undefined, a.cookie, 403);
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='ACTIVE' WHERE tenant_id=$1",
      [ta],
    );
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
        [grants.EDIR_MEMBERSHIP_CREATE!.role],
      );
    });
    await call(members, "POST", memberInput, a.cookie, 403);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='ACTIVE' WHERE role_id=$1",
        [grants.EDIR_MEMBERSHIP_CREATE!.role],
      );
    });
    // Resource grants authorize only the requested workspace, never other resources.
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.role_assignment SET resource_type='EDIR_WORKSPACE',resource_id=$2 WHERE role_assignment_id=$1",
        [grants.EDIR_MEMBERSHIP_READ!.assignment, ws.workspaceId],
      );
    });
    await call(members);
    const capacityRace = await Promise.all(
      [1, 2].map(() =>
        fetch(`${base}${path()}`, {
          method: "POST",
          headers: { cookie: a.cookie, "content-type": "application/json" },
          body: JSON.stringify({ name: "Second Edir" }),
        }),
      ),
    );
    assert.deepEqual(
      capacityRace.map((response) => response.status).sort(),
      [201, 409],
    );
    console.log(
      "[CHECK] Concurrent creation consumed exactly one remaining enterprise slot.",
    );
    const ws2 = await capacityRace
      .find((response) => response.status === 201)!
      .json();
    assert.equal((await call(`${path()}/available-actions`)).establish, false);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant SET edir_workspace_capacity=3 WHERE tenant_id=$1",
        [ta],
      );
    });
    await call(
      `${path()}/${ws2.workspaceId}/memberships`,
      "GET",
      undefined,
      a.cookie,
      403,
    );
    assert.equal(
      (await call(`${path()}/available-actions?workspaceId=${ws2.workspaceId}`))
        .readMembers,
      false,
    );
    assert.equal(
      (await call(`${path()}/available-actions?workspaceId=${ws.workspaceId}`))
        .readMembers,
      true,
    );
    await call(
      `${path()}/${ws2.workspaceId}/rules`,
      "POST",
      { effectiveDate: today },
      a.cookie,
      201,
    );
    // Legacy MANUAL rule payloads stay intact, but never enable manual allocation.
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE edir.rule_version SET rule_payload=jsonb_set(rule_payload,'{membership,memberNumberAssignment}','\"MANUAL\"') WHERE edir_workspace_id=$1",
        [ws2.workspaceId],
      );
    });
    const independent = `${path()}/${ws2.workspaceId}/memberships`;
    const reused = await call(independent, "POST", memberInput, a.cookie, 201);
    assert.equal(reused.memberNumber, "1");
    assert.equal(reused.userId, person.userId);
    assert.notEqual(reused.membershipId, registered.membershipId);
    const concurrentPeople = await Promise.all(
      ["Concurrent A", "Concurrent B"].map((givenName) =>
        call(personPath, "POST", { givenName }, a.cookie, 201),
      ),
    );
    const distinctRace = await Promise.all(
      concurrentPeople.map((p) =>
        call(
          independent,
          "POST",
          { ...memberInput, userId: p.userId },
          a.cookie,
          201,
        ),
      ),
    );
    assert.deepEqual(distinctRace.map((m) => m.memberNumber).sort(), [
      "2",
      "3",
    ]);
    await withTenantTransaction(ta, async (tx) => {
      const unchanged = await tx.platformUserAccount.findUniqueOrThrow({
        where: { userId: person.userId },
      });
      assert.equal(unchanged.givenName, "First");
      assert.equal(unchanged.phone, "+251900000001");
      assert.equal(unchanged.accountStatus, "ACTIVE");
      const retained = await tx.edirRuleVersion.findFirstOrThrow({
        where: { edirWorkspaceId: ws2.workspaceId },
      });
      assert.equal(
        (
          retained.rulePayload as {
            membership: { memberNumberAssignment: string };
          }
        ).membership.memberNumberAssignment,
        "MANUAL",
      );
    });
    const setup = await call(
      path(),
      "POST",
      { name: "Rollback setup" },
      a.cookie,
      201,
    );
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant SET edir_workspace_capacity=4 WHERE tenant_id=$1",
        [ta],
      );
    });
    const before = await withTenantTransaction(ta, async (tx) => ({
      memberships: await tx.edirMembership.count(),
      histories: await tx.edirMembershipHistory.count(),
      audits: await tx.auditAuditEvent.count(),
      workspaces: await tx.edirWorkspace.count(),
      rules: await tx.edirRuleVersion.count(),
    }));
    const third = await call(
      personPath,
      "POST",
      { givenName: "Rollback" },
      a.cookie,
      201,
    );
    const originalTransaction = prisma.$transaction.bind(prisma);
    prisma.$transaction = ((callback: unknown, options?: unknown) =>
      originalTransaction(
        async (tx) =>
          (callback as (tx: unknown) => unknown)(
            new Proxy(tx, {
              get(target, key) {
                if (key === "auditAuditEvent")
                  return new Proxy(target.auditAuditEvent, {
                    get(delegate, field) {
                      return field === "create"
                        ? async () => {
                            throw new Error("Controlled audit outage");
                          }
                        : Reflect.get(delegate, field);
                    },
                  });
                return Reflect.get(target, key);
              },
            }),
          ),
        options as never,
      )) as typeof prisma.$transaction;
    try {
      await call(
        members,
        "POST",
        { ...memberInput, userId: third.userId },
        a.cookie,
        500,
      );
      await call(path(), "POST", { name: "Must roll back" }, a.cookie, 500);
      await call(
        `${path()}/${setup.workspaceId}/rules`,
        "POST",
        { effectiveDate: today },
        a.cookie,
        500,
      );
    } finally {
      prisma.$transaction = originalTransaction as typeof prisma.$transaction;
    }
    await withTenantTransaction(ta, async (tx) => {
      assert.equal(await tx.edirMembership.count(), before.memberships);
      assert.equal(await tx.edirMembershipHistory.count(), before.histories);
      assert.equal(await tx.auditAuditEvent.count(), before.audits + 1);
      assert.equal(await tx.edirWorkspace.count(), before.workspaces);
      assert.equal(await tx.edirRuleVersion.count(), before.rules);
      assert.equal(
        (
          await tx.edirWorkspace.findUniqueOrThrow({
            where: { edirWorkspaceId: setup.workspaceId },
          })
        ).status,
        "SETUP",
      );
      assert.equal(
        (
          await tx.edirWorkspace.findUniqueOrThrow({
            where: { edirWorkspaceId: ws.workspaceId },
          })
        ).lastMemberNumber,
        2n,
      );
      const histories = await tx.edirMembershipHistory.findMany();
      assert.equal(histories.length, 5);
      assert(
        histories.every(
          (h) => h.status === "ACTIVE" && h.changedByUserId === ua,
        ),
      );
      const events = await tx.auditAuditEvent.findMany({
        where: { domain: "EDIR" },
      });
      assert(
        events.every(
          (e) =>
            e.actorUserId === ua &&
            e.effectiveActorUserId === ua &&
            JSON.stringify(e.contextJson) === "{}",
        ),
      );
      assert.equal(await tx.equbWorkspace.count(), 0);
      assert.equal(await tx.equbCycleParticipation.count(), 0);
      assert.equal(await tx.auditTrustEvent.count(), 0);
    });
    const afterRollback = await call(
      members,
      "POST",
      { ...memberInput, userId: third.userId },
      a.cookie,
      201,
    );
    assert.equal(afterRollback.memberNumber, "3");
    console.log(
      "[CHECK] Server allocation 1/2/3, distinct-person concurrency, duplicate identity, independent workspace numbering, legacy rules, immutable ordinary API and counter/audit/history rollback passed.",
    );
    await verifyFamily({
      call,
      fixture,
      base,
      tenant: ta,
      otherTenant: tb,
      user: ua,
      access: aa,
      cookie: a.cookie,
      entryCookie: c.cookie,
      workspace: ws.workspaceId,
      otherWorkspace: ws2.workspaceId,
      membership: registered.membershipId,
      otherMembership: [...page.memberships, ...page2.memberships].find(
        (m) => m.membershipId !== registered.membershipId,
      )!.membershipId,
      memberPerson: person.userId,
      otherPerson: otherPerson.userId,
      personPath,
      grants,
      chairpersonRoleAssignment: chairpersonRole.assignment,
    });
    await verifyBylaws({
      call,
      fixture,
      base,
      tenant: ta,
      otherTenant: tb,
      user: ua,
      access: aa,
      cookie: a.cookie,
      entryCookie: c.cookie,
      workspace: ws.workspaceId,
      otherWorkspace: ws2.workspaceId,
      setupWorkspace: setup.workspaceId,
      grants,
    });
    assert.equal(await prisma.edirWorkspace.count(), 0);
    assert.equal(await prisma.edirMembership.count(), 0);
    await assert.rejects(
      withTenantTransaction(tb, (tx) =>
        tx.edirMembership.create({
          data: {
            tenantId: tb,
            edirWorkspaceId: other.workspaceId,
            userId: person.userId,
            memberNumber: "cross",
            currentStatus: "ACTIVE",
            joinDate: new Date(),
          },
        }),
      ),
    );
    await assert.rejects(
      withTenantTransaction(tb, (tx) =>
        tx.edirMembership.create({
          data: {
            tenantId: tb,
            edirWorkspaceId: ws.workspaceId,
            userId: otherPerson.userId,
            memberNumber: "cross",
            currentStatus: "ACTIVE",
            joinDate: new Date(),
          },
        }),
      ),
    );
    console.log(
      "[PASS] EDIR setup/activation, effective rules, Person registration, resource permissions, tenant/product isolation, bounded reads, duplicates/concurrency, audit/history atomicity and RLS.",
    );
  } finally {
    await app.close();
    for (const tenant of tenants)
      await fixture.scope(tenant, async () => {
        for (const table of [
          "edir.bylaw_history",
          "edir.bylaw_version",
          "edir.relationship_history",
          "edir.relationship",
          "edir.membership_history",
          "edir.membership",
          "edir.rule_version",
          "edir.workspace",
          "audit.audit_event",
          "platform.user_account",
        ])
          await fixture.admin.query(`DELETE FROM ${table} WHERE tenant_id=$1`, [
            tenant,
          ]);
      });
    await fixture.cleanup(authIds);
    await disconnectDatabase();
  }
  console.log("BIQUEDIR EDIR VERIFICATION PASS (fixtures cleaned)");
}
main().catch((error) => {
  console.error(
    error instanceof assert.AssertionError
      ? error.message
      : `EDIR verification failed (${error?.name ?? "Error"}, code ${error?.code ?? "unavailable"}; sensitive details suppressed).`,
  );
  process.exitCode = 1;
});
