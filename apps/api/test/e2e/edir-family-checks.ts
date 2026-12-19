import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma, withTenantTransaction } from "@biquedir/database";
import type { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";

export async function verifyFamily(c: {
  call: (
    path: string,
    method?: string,
    body?: unknown,
    cookie?: string,
    status?: number,
  ) => Promise<any>;
  fixture: Awaited<ReturnType<typeof createWorkspaceFixtures>>;
  base: string;
  tenant: string;
  otherTenant: string;
  user: string;
  access: string;
  cookie: string;
  entryCookie: string;
  workspace: string;
  otherWorkspace: string;
  membership: string;
  otherMembership: string;
  memberPerson: string;
  otherPerson: string;
  personPath: string;
  grants: Record<string, { role: string; assignment: string }>;
  chairpersonRoleAssignment: string;
}) {
  const { call, fixture, tenant, workspace, membership, cookie } = c;
  const prefix = `/api/edir/tenants/${tenant}/workspaces/${workspace}/memberships/${membership}/family`;
  const related = await call(
    c.personPath,
    "POST",
    { givenName: "Family person", phone: "+251900000009" },
    cookie,
    201,
  );
  const input = {
    relatedUserId: related.userId,
    relationshipType: "SPOUSE",
    effectiveFrom: "2020-01-01",
  };
  const today = new Date().toISOString().slice(0, 10);
  assert.equal((await call(prefix)).relationships.length, 0);
  await call(prefix, "GET", undefined, "", 401);
  await call(prefix, "POST", input, "", 401);
  await call(prefix, "GET", undefined, c.entryCookie, 403);
  await call(prefix, "POST", input, c.entryCookie, 403);
  for (const body of [
    { ...input, relatedUserId: c.memberPerson },
    { ...input, effectiveFrom: "2999-01-01" },
    { ...input, effectiveFrom: "2026-02-30" },
    { ...input, relationshipType: "WIFE" },
    { ...input, eligibilityCategory: "ELIGIBLE" },
    { ...input, tenantId: c.otherTenant },
    { ...input, actorUserId: c.user },
    { ...input, status: "ENDED" },
    { ...input, effectiveTo: today },
  ])
    await call(prefix, "POST", body, cookie, 400);
  await call(
    prefix,
    "POST",
    { ...input, relatedUserId: c.otherPerson },
    cookie,
    404,
  );
  await call(
    prefix,
    "POST",
    { ...input, relatedUserId: randomUUID() },
    cookie,
    404,
  );
  await call(
    prefix.replace(workspace, c.otherWorkspace),
    "POST",
    input,
    cookie,
    404,
  );
  await call(
    prefix.replace(membership, randomUUID()),
    "POST",
    input,
    cookie,
    404,
  );
  const footprint = await withTenantTransaction(tenant, async (tx) => ({
    memberships: await tx.edirMembership.count(),
    counter: (
      await tx.edirWorkspace.findUniqueOrThrow({
        where: { edirWorkspaceId: workspace },
      })
    ).lastMemberNumber,
    access: await tx.platformTenantAccess.count(),
  }));
  const current = await call(prefix, "POST", input, cookie, 201);
  assert.equal(current.membershipId, membership);
  assert.equal(current.relatedUserId, related.userId);
  assert.equal(current.relationshipType, "SPOUSE");
  assert.equal(current.status, "ACTIVE");
  assert.equal(current.effectiveTo, null);
  assert(!("phone" in current.person));
  assert(!("eligibilityCategory" in current));
  let detail = await call(`${prefix}/${current.relationshipId}`);
  assert.equal(detail.history.length, 1);
  await call(prefix, "POST", input, cookie, 409);
  await call(`${prefix}/${randomUUID()}`, "GET", undefined, cookie, 404);
  for (const suffix of ["?limit=21", "?after=invalid", "?unexpected=1"])
    await call(`${prefix}${suffix}`, "GET", undefined, cookie, 400);
  await withTenantTransaction(tenant, async (tx) => {
    assert.equal(await tx.edirMembership.count(), footprint.memberships);
    assert.equal(
      (
        await tx.edirWorkspace.findUniqueOrThrow({
          where: { edirWorkspaceId: workspace },
        })
      ).lastMemberNumber,
      footprint.counter,
    );
    assert.equal(await tx.platformTenantAccess.count(), footprint.access);
    const stored = await tx.edirRelationship.findUniqueOrThrow({
      where: { edirRelationshipId: current.relationshipId },
    });
    assert.equal(stored.eligibilityCategory, null);
    assert.equal(
      (
        await tx.platformUserAccount.findUniqueOrThrow({
          where: { userId: related.userId },
        })
      ).phone,
      "+251900000009",
    );
    assert.equal(await tx.equbCycleParticipation.count(), 0);
    assert.equal(await tx.edirBenefitCase.count(), 0);
  });
  // Read, management and P06 authority remain independent.
  async function role(permission: string, active: boolean) {
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status=$2 WHERE role_id=$1",
        [c.grants[permission]!.role, active ? "ACTIVE" : "INACTIVE"],
      );
    });
  }
  await role("EDIR_FAMILY_READ", false);
  await call(prefix, "GET", undefined, cookie, 403);
  await role("EDIR_FAMILY_READ", true);
  await role("EDIR_FAMILY_MANAGE", false);
  await call(
    prefix,
    "POST",
    { ...input, relationshipType: "CHILD" },
    cookie,
    403,
  );
  await call(
    `${prefix}/${current.relationshipId}/end`,
    "POST",
    { effectiveTo: today },
    cookie,
    403,
  );
  await role("EDIR_FAMILY_MANAGE", true);
  await role("PERSON_CREATE", false);
  await call(
    c.personPath,
    "POST",
    { givenName: "Denied family person" },
    cookie,
    403,
  );
  await role("PERSON_CREATE", true);
  await role("PERSON_READ", false);
  await call(`${c.personPath}/lookup`, "POST", { name: "Family" }, cookie, 403);
  await call(prefix);
  await role("PERSON_READ", true);
  await fixture.scope(tenant, async () => {
    await fixture.admin.query(
      "UPDATE platform.tenant_access SET access_status='REVOKED' WHERE tenant_access_id=$1",
      [c.access],
    );
  });
  await call(prefix, "GET", undefined, cookie, 403);
  await fixture.scope(tenant, async () => {
    await fixture.admin.query(
      "UPDATE platform.tenant_access SET access_status='ACTIVE' WHERE tenant_access_id=$1",
      [c.access],
    );
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='SUSPENDED' WHERE tenant_id=$1",
      [tenant],
    );
  });
  await call(prefix, "POST", input, cookie, 403);
  await fixture.scope(tenant, async () => {
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='ACTIVE' WHERE tenant_id=$1",
      [tenant],
    );
  });
  // Inject failures after material writes; no private database details are logged.
  const original = prisma.$transaction.bind(prisma);
  async function outage(
    delegate: "auditAuditEvent" | "edirRelationshipHistory",
    work: () => Promise<void>,
  ) {
    prisma.$transaction = ((callback: unknown, options?: unknown) =>
      original(
        async (tx) =>
          (callback as (tx: unknown) => unknown)(
            new Proxy(tx, {
              get(target, key) {
                if (key === delegate)
                  return new Proxy(target[delegate], {
                    get(model, field) {
                      return field === "create"
                        ? async () => {
                            throw new Error("Controlled family outage");
                          }
                        : Reflect.get(model, field);
                    },
                  });
                return Reflect.get(target, key);
              },
            }),
          ),
        options as never,
      )) as typeof prisma.$transaction;
    try {
      await work();
    } finally {
      prisma.$transaction = original as typeof prisma.$transaction;
    }
  }
  const before = await withTenantTransaction(tenant, async (tx) => ({
    relations: await tx.edirRelationship.count(),
    history: await tx.edirRelationshipHistory.count(),
    audits: await tx.auditAuditEvent.count(),
  }));
  for (const delegate of [
    "auditAuditEvent",
    "edirRelationshipHistory",
  ] as const)
    await outage(delegate, async () => {
      await call(
        prefix,
        "POST",
        { ...input, relationshipType: "CHILD" },
        cookie,
        500,
      );
      await call(
        `${prefix}/${current.relationshipId}/end`,
        "POST",
        { effectiveTo: "2020-12-31" },
        cookie,
        500,
      );
    });
  await withTenantTransaction(tenant, async (tx) => {
    assert.equal(await tx.edirRelationship.count(), before.relations);
    assert.equal(await tx.edirRelationshipHistory.count(), before.history);
    assert.equal(await tx.auditAuditEvent.count(), before.audits);
  });
  detail = await call(`${prefix}/${current.relationshipId}`);
  assert.equal(detail.status, "ACTIVE");
  assert.equal(detail.history.length, 1);
  for (const effectiveTo of ["2019-12-31", "2999-01-01", "2026-02-30"])
    await call(
      `${prefix}/${current.relationshipId}/end`,
      "POST",
      { effectiveTo },
      cookie,
      400,
    );
  await call(
    `${prefix}/${current.relationshipId}/end`,
    "POST",
    { effectiveTo: "2020-12-31" },
    cookie,
    201,
  );
  detail = await call(`${prefix}/${current.relationshipId}`);
  assert.equal(detail.status, "ENDED");
  assert.equal(detail.effectiveTo, "2020-12-31");
  assert.deepEqual(
    detail.history.map((h: any) => h.status),
    ["ACTIVE", "ENDED"],
  );
  await call(
    `${prefix}/${current.relationshipId}/end`,
    "POST",
    { effectiveTo: today },
    cookie,
    409,
  );
  await call(
    prefix,
    "POST",
    { ...input, effectiveFrom: "2020-12-31" },
    cookie,
    409,
  );
  const again = await call(
    prefix,
    "POST",
    { ...input, effectiveFrom: "2021-01-01" },
    cookie,
    201,
  );
  assert.notEqual(again.relationshipId, current.relationshipId);
  const race = await Promise.all(
    [1, 2].map(() =>
      fetch(`${c.base}${prefix}`, {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ ...input, relationshipType: "CHILD" }),
      }),
    ),
  );
  assert.deepEqual(race.map((response) => response.status).sort(), [201, 409]);
  for (const relationshipType of ["FATHER", "MOTHER"])
    assert.equal(
      (await call(prefix, "POST", { ...input, relationshipType }, cookie, 201))
        .relationshipType,
      relationshipType,
    );
  await call(
    `${prefix.replace(membership, c.otherMembership)}/${current.relationshipId}`,
    "GET",
    undefined,
    cookie,
    404,
  );
  await call(
    `${prefix}/${randomUUID()}/end`,
    "POST",
    { effectiveTo: today },
    cookie,
    404,
  );
  for (const method of ["DELETE"])
    assert.equal(
      (
        await fetch(`${c.base}${prefix}/${current.relationshipId}`, {
          method,
          headers: { cookie },
        })
      ).status,
      404,
    );
  const all = await call(`${prefix}?limit=1`);
  assert.equal(all.hasMore, true);
  const next = await call(`${prefix}?limit=1&after=${all.nextCursor}`);
  assert.notEqual(
    all.relationships[0].relationshipId,
    next.relationships[0].relationshipId,
  );
  // Existing related Person may independently register without identity duplication.
  await call(
    prefix.replace(membership, c.otherMembership),
    "POST",
    input,
    cookie,
    201,
  );
  const own = await call(
    `/api/edir/tenants/${tenant}/workspaces/${workspace}/memberships`,
    "POST",
    { userId: related.userId, joinDate: today },
    cookie,
    201,
  );
  assert.equal(own.userId, related.userId);
  assert.equal(await prisma.edirRelationship.count(), 0);
  assert.equal(await prisma.edirRelationshipHistory.count(), 0);
  await withTenantTransaction(c.otherTenant, async (tx) => {
    assert.equal(await tx.edirRelationship.count(), 0);
    assert.equal(await tx.edirRelationshipHistory.count(), 0);
  });
  await assert.rejects(
    withTenantTransaction(c.otherTenant, (tx) =>
      tx.edirRelationship.create({
        data: {
          tenantId: c.otherTenant,
          edirWorkspaceId: workspace,
          edirMembershipId: membership,
          relatedUserId: c.otherPerson,
          relationshipType: "SPOUSE",
          effectiveFrom: new Date("2020-01-01"),
        },
      }),
    ),
  );
  await assert.rejects(
    withTenantTransaction(c.otherTenant, (tx) =>
      tx.edirRelationshipHistory.create({
        data: {
          tenantId: tenant,
          edirWorkspaceId: workspace,
          edirRelationshipId: current.relationshipId,
          actorUserId: c.user,
          status: "ACTIVE",
          effectiveFrom: new Date("2020-01-01"),
        },
      }),
    ),
  );
  await assert.rejects(
    withTenantTransaction(tenant, (tx) =>
      tx.edirRelationship.create({
        data: {
          tenantId: tenant,
          edirWorkspaceId: workspace,
          edirMembershipId: membership,
          relatedUserId: c.memberPerson,
          relationshipType: "CHILD",
          effectiveFrom: new Date("2020-01-01"),
        },
      }),
    ),
  );
  for (const work of [
    () =>
      withTenantTransaction(tenant, (tx) =>
        tx.edirRelationshipHistory.updateMany({ data: { status: "ENDED" } }),
      ),
    () =>
      withTenantTransaction(tenant, (tx) =>
        tx.edirRelationshipHistory.deleteMany(),
      ),
  ]) {
    try {
      assert.equal((await work()).count, 0);
    } catch (error) {
      if (error instanceof assert.AssertionError) throw error;
    }
  }
  assert.equal(
    (await call(`${prefix}/${current.relationshipId}`)).history.length,
    2,
  );
  assert.equal(
    (await call(`${prefix}/${again.relationshipId}`)).history[0].status,
    "ACTIVE",
  );
  const clearedPhone = await call(
    `${prefix}/${again.relationshipId}`,
    "PATCH",
    {
      relatedPersonName: "Family person",
      relationshipType: "SPOUSE",
      effectiveFrom: "2021-01-01",
      noPhone: true,
    },
    cookie,
  );
  assert.equal(clearedPhone.person.phone, null);
  const restoredPhone = await call(
    `${prefix}/${again.relationshipId}`,
    "PATCH",
    {
      relatedPersonName: "Family person",
      relationshipType: "SPOUSE",
      effectiveFrom: "2021-01-01",
      phone: "+251900000009",
    },
    cookie,
  );
  assert.equal(restoredPhone.person.phone, "+251900000009");
  const membershipPath =
    `/api/edir/tenants/${tenant}/workspaces/${workspace}/memberships/${membership}`;
  await call(
    `${membershipPath}/household-head/status`,
    "PATCH",
    { status: "DECEASED" },
    cookie,
  );
  await call(
    `${membershipPath}/household-head/successor`,
    "POST",
    { relationshipId: again.relationshipId },
    cookie,
    201,
  );
  let familyPage = await call(prefix);
  let currentSuccessor = familyPage.relationships.find(
    (relationship: any) => relationship.relationshipId === again.relationshipId,
  );
  assert.equal(currentSuccessor.status, "ACTIVE");
  assert.equal(currentSuccessor.effectiveTo, null);
  assert.equal(currentSuccessor.lifeStatus, "ALIVE");
  assert.equal(familyPage.currentHead.userId, again.relatedUserId);
  await call(
    `${prefix}/${again.relationshipId}/status`,
    "PATCH",
    { status: "DECEASED" },
    cookie,
  );
  familyPage = await call(prefix);
  currentSuccessor = familyPage.relationships.find(
    (relationship: any) => relationship.relationshipId === again.relationshipId,
  );
  assert.equal(currentSuccessor.lifeStatus, "DECEASED");
  assert.equal(familyPage.headLifeStatus, "DECEASED");
  await call(
    `${membershipPath}/household-head/status`,
    "PATCH",
    { status: "ALIVE" },
    cookie,
  );
  familyPage = await call(prefix);
  currentSuccessor = familyPage.relationships.find(
    (relationship: any) => relationship.relationshipId === again.relationshipId,
  );
  assert.equal(currentSuccessor.lifeStatus, "ALIVE");
  assert.equal(familyPage.headLifeStatus, "ALIVE");
  const editedSuccessor = await call(
    `${prefix}/${again.relationshipId}`,
    "PATCH",
    {
      relatedPersonName: "Family person",
      relationshipType: "SPOUSE",
      effectiveFrom: "2021-01-02",
      phone: "+251900000009",
    },
    cookie,
  );
  assert.equal(editedSuccessor.status, "ACTIVE");
  assert.equal(editedSuccessor.effectiveTo, null);
  assert.equal(editedSuccessor.effectiveFrom, "2021-01-02");
  await fixture.scope(tenant, async () => {
    await fixture.admin.query(
      "UPDATE platform.role_assignment SET effective_to=now() WHERE role_assignment_id=$1",
      [c.chairpersonRoleAssignment],
    );
  });
  const membershipsPath =
    `/api/edir/tenants/${tenant}/workspaces/${workspace}/memberships`;
  try {
    await call(
      prefix,
      "POST",
      { ...input, relationshipType: "CHILD", effectiveFrom: today },
      cookie,
      403,
    );
    await call(
      `${membershipsPath}/${membership}`,
      "PATCH",
      {},
      cookie,
      403,
    );
    await call(
      `${prefix}/${again.relationshipId}`,
      "PATCH",
      {
        relatedPersonName: "Family person",
        relationshipType: "SPOUSE",
        effectiveFrom: "2021-01-01",
        noPhone: true,
      },
      cookie,
      403,
    );
    await call(`${membershipsPath}/import`, "POST", {}, cookie, 403);
    await call(
      `${membershipsPath}/${membership}/avatar`,
      "POST",
      {},
      cookie,
      403,
    );
    await call(
      `${membershipsPath}/${membership}/household-head/avatar`,
      "POST",
      {},
      cookie,
      403,
    );
    await call(
      `${membershipsPath}/${membership}/household-head/successor`,
      "POST",
      {},
      cookie,
      403,
    );
  } finally {
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role_assignment SET effective_to=NULL WHERE role_assignment_id=$1",
        [c.chairpersonRoleAssignment],
      );
    });
  }
  await withTenantTransaction(tenant, async (tx) => {
    const events = await tx.auditAuditEvent.findMany({
      where: { resourceType: "EDIR_FAMILY_RELATIONSHIP" },
    });
    assert(events.length >= 3);
    assert(
      events.every(
        (e) =>
          e.actorUserId === c.user &&
          e.effectiveActorUserId === c.user &&
          JSON.stringify(e.contextJson) === "{}",
      ),
    );
    const history = await tx.edirRelationshipHistory.findMany();
    assert(history.every((h) => h.actorUserId === c.user));
  });
  console.log(
    "[PASS] E04 direction, Person reuse/no implied membership or eligibility, periods, ending, independent permissions, RLS and atomic relationship/history/audit.",
  );
}
