import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma, withTenantTransaction } from "@biquedir/database";
import type { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";

export async function verifyBylaws(c: {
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
  setupWorkspace: string;
  grants: Record<string, { role: string; assignment: string }>;
}) {
  const { call, fixture, tenant, workspace, cookie } = c;
  const root = `/api/edir/tenants/${tenant}/workspaces`,
    prefix = `${root}/${workspace}/bylaws`;
  const today = new Date().toISOString().slice(0, 10),
    initial = {
      title: "Recorded governing bylaws",
      body: "Purpose\nThese are human governance records, not executable settings.",
    };
  const configuration = await withTenantTransaction(tenant, (tx) =>
    tx.edirRuleVersion.findMany({ orderBy: { edirRuleVersionId: "asc" } }),
  );
  assert.equal((await call(prefix)).current, null);
  assert.equal((await call(prefix)).versions.length, 0);
  await call(prefix, "GET", undefined, "", 401);
  await call(prefix, "POST", initial, "", 401);
  await call(prefix, "GET", undefined, c.entryCookie, 403);
  await call(prefix, "POST", initial, c.entryCookie, 403);
  await call(
    prefix.replace(tenant, c.otherTenant),
    "GET",
    undefined,
    cookie,
    403,
  );
  await call(`${root}/${randomUUID()}/bylaws`, "POST", initial, cookie, 404);
  for (const body of [
    { ...initial, tenantId: tenant },
    { ...initial, status: "EFFECTIVE" },
    { ...initial, createdByUserId: c.user },
    { ...initial, workspaceId: c.otherWorkspace },
    { ...initial, body: "  " },
    { ...initial, body: "x".repeat(50001) },
    { ...initial, body: "bad\u0000" },
  ])
    await call(prefix, "POST", body, cookie, 400);
  for (const query of ["?limit=21", "?before=invalid", "?unexpected=1"])
    await call(`${prefix}${query}`, "GET", undefined, cookie, 400);
  const draft = await call(prefix, "POST", initial, cookie, 201);
  assert.equal(draft.version, 1);
  assert.equal(draft.status, "DRAFT");
  assert.equal(draft.workspaceId, workspace);
  assert.equal(draft.createdByUserId, c.user);
  await call(prefix, "POST", initial, cookie, 409);
  const id = `${prefix}/${draft.bylawVersionId}`;
  await call(
    id.replace(workspace, c.otherWorkspace),
    "GET",
    undefined,
    cookie,
    404,
  );
  await call(
    `${id.replace(workspace, c.otherWorkspace)}/draft`,
    "POST",
    { ...initial, revision: 1 },
    cookie,
    404,
  );
  let detail = await call(id);
  assert.equal(detail.body, initial.body);
  assert.equal(detail.history.length, 1);
  const edited = {
    ...initial,
    body: `${initial.body}\nDraft clarification.`,
    revision: 1,
  };
  const change = await call(`${id}/draft`, "POST", edited, cookie, 201);
  assert.equal(change.revision, 2);
  await call(`${id}/draft`, "POST", edited, cookie, 409);
  const adopt = {
    revision: 2,
    adoptionDate: "2020-01-01",
    effectiveFrom: "2020-01-02",
  };
  await call(`${id}/adopt`, "POST", { ...adopt, revision: 1 }, cookie, 409);
  await call(
    `${id}/adopt`,
    "POST",
    { ...adopt, adoptionDate: "2020-01-03" },
    cookie,
    400,
  );
  await call(
    `${id}/adopt`,
    "POST",
    { ...adopt, effectiveFrom: "2999-01-01" },
    cookie,
    400,
  );
  await call(`${id}/adopt`, "POST", adopt, cookie, 201);
  await call(`${id}/adopt`, "POST", adopt, cookie, 409);
  await call(`${id}/draft`, "POST", { ...edited, revision: 2 }, cookie, 409);
  assert.equal(
    (await call(prefix)).current.bylawVersionId,
    draft.bylawVersionId,
  );
  for (const method of ["PATCH", "DELETE"])
    assert.equal(
      (
        await fetch(`${c.base}${id}`, {
          method,
          headers: { cookie, "content-type": "application/json" },
          body: method === "PATCH" ? JSON.stringify(initial) : undefined,
        })
      ).status,
      404,
    );
  async function role(permission: string, active: boolean) {
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status=$2 WHERE role_id=$1",
        [c.grants[permission]!.role, active ? "ACTIVE" : "INACTIVE"],
      );
    });
  }
  await role("EDIR_BYLAW_READ", false);
  await call(prefix, "GET", undefined, cookie, 403);
  await call(id, "GET", undefined, cookie, 403);
  await role("EDIR_BYLAW_READ", true);
  await role("EDIR_BYLAW_MANAGE", false);
  await call(prefix, "POST", initial, cookie, 403);
  await call(`${id}/adopt`, "POST", adopt, cookie, 403);
  await call(id);
  await role("EDIR_BYLAW_MANAGE", true);
  await fixture.scope(tenant, async () => {
    await fixture.admin.query(
      "UPDATE platform.role_assignment SET resource_type='EDIR_WORKSPACE',resource_id=$2 WHERE role_assignment_id=$1",
      [c.grants.EDIR_BYLAW_READ!.assignment, workspace],
    );
  });
  await call(
    `${root}/${c.otherWorkspace}/bylaws`,
    "GET",
    undefined,
    cookie,
    403,
  );
  await fixture.scope(tenant, async () => {
    await fixture.admin.query(
      "UPDATE platform.role_assignment SET resource_type=NULL,resource_id=NULL WHERE role_assignment_id=$1",
      [c.grants.EDIR_BYLAW_READ!.assignment],
    );
  });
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
      "UPDATE platform.tenant_product_access SET enabled=false WHERE tenant_id=$1 AND product_code='EDIR'",
      [tenant],
    );
  });
  await call(prefix, "POST", initial, cookie, 403);
  await fixture.scope(tenant, async () => {
    await fixture.admin.query(
      "UPDATE platform.tenant_product_access SET enabled=true WHERE tenant_id=$1 AND product_code='EDIR'",
      [tenant],
    );
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='SUSPENDED' WHERE tenant_id=$1",
      [tenant],
    );
  });
  await call(prefix, "GET", undefined, cookie, 403);
  await fixture.scope(tenant, async () => {
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='ACTIVE' WHERE tenant_id=$1",
      [tenant],
    );
  });
  const original = prisma.$transaction.bind(prisma);
  async function outage(
    delegate: "auditAuditEvent" | "edirBylawHistory",
    work: () => Promise<void>,
    failAt = 1,
  ) {
    prisma.$transaction = ((callback: unknown, options?: unknown) =>
      original(async (tx) => {
        let calls = 0;
        return (callback as (tx: unknown) => unknown)(
          new Proxy(tx, {
            get(target, key) {
              if (key === delegate)
                return new Proxy(target[delegate], {
                  get(model, field) {
                    return field === "create"
                      ? async (...args: any[]) => {
                          if (++calls === failAt)
                            throw new Error(
                              "Controlled bylaw recording outage",
                            );
                          return (model.create as (...args: any[]) => unknown)(
                            ...args,
                          );
                        }
                      : Reflect.get(model, field);
                  },
                });
              return Reflect.get(target, key);
            },
          }),
        );
      }, options as never)) as typeof prisma.$transaction;
    try {
      await work();
    } finally {
      prisma.$transaction = original as typeof prisma.$transaction;
    }
  }
  const baseline = await withTenantTransaction(tenant, async (tx) => ({
    versions: await tx.edirBylawVersion.count(),
    history: await tx.edirBylawHistory.count(),
    audit: await tx.auditAuditEvent.count(),
  }));
  for (const delegate of ["auditAuditEvent", "edirBylawHistory"] as const)
    await outage(delegate, () =>
      call(prefix, "POST", initial, cookie, 500).then(() => undefined),
    );
  assert.deepEqual(
    await withTenantTransaction(tenant, async (tx) => ({
      versions: await tx.edirBylawVersion.count(),
      history: await tx.edirBylawHistory.count(),
      audit: await tx.auditAuditEvent.count(),
    })),
    baseline,
  );
  const requests = await Promise.all(
    [1, 2].map(() =>
      fetch(`${c.base}${prefix}`, {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ ...initial, title: "Amended bylaws" }),
      }),
    ),
  );
  assert.deepEqual(requests.map((r) => r.status).sort(), [201, 409]);
  const second = await requests.find((r) => r.status === 201)!.json();
  assert.equal(second.version, 2);
  const secondId = `${prefix}/${second.bylawVersionId}`,
    amendment = { revision: 1, adoptionDate: today, effectiveFrom: today };
  await call(
    `${secondId}/adopt`,
    "POST",
    { ...amendment, adoptionDate: "2021-01-01", effectiveFrom: "2021-01-01" },
    cookie,
    409,
  );
  for (const delegate of ["auditAuditEvent", "edirBylawHistory"] as const) {
    await outage(delegate, async () => {
      await call(
        `${secondId}/draft`,
        "POST",
        { ...initial, revision: 1 },
        cookie,
        500,
      );
      await call(`${secondId}/adopt`, "POST", amendment, cookie, 500);
    });
    assert.equal((await call(secondId)).revision, 1);
    assert.equal((await call(secondId)).status, "DRAFT");
    assert.equal((await call(id)).effectiveTo, null);
    await outage(
      delegate,
      () =>
        call(`${secondId}/adopt`, "POST", amendment, cookie, 500).then(
          () => undefined,
        ),
      2,
    );
    assert.equal((await call(secondId)).status, "DRAFT");
    assert.equal((await call(id)).effectiveTo, null);
    assert.equal((await call(id)).history.length, 3);
  }
  await call(`${secondId}/adopt`, "POST", amendment, cookie, 201);
  detail = await call(id);
  assert.equal(detail.status, "SUPERSEDED");
  assert.equal(detail.body, edited.body);
  assert.equal(detail.adoptionDate, adopt.adoptionDate);
  assert.equal(detail.effectiveFrom, adopt.effectiveFrom);
  assert.equal(detail.effectiveTo, today);
  assert.deepEqual(
    new Set(detail.history.map((h: any) => h.action)),
    new Set(["DRAFT_CREATED", "DRAFT_UPDATED", "ADOPTED", "SUPERSEDED"]),
  );
  assert(detail.history.every((h: any) => h.actorUserId === c.user));
  assert.equal(
    (await call(prefix)).current.bylawVersionId,
    second.bylawVersionId,
  );
  const firstPage = await call(`${prefix}?limit=1`);
  assert.equal(firstPage.versions[0].version, 2);
  assert.equal(firstPage.hasMore, true);
  assert.equal(
    (await call(`${prefix}?limit=1&before=${firstPage.nextCursor}`)).versions[0]
      .version,
    1,
  );
  assert.deepEqual(
    await withTenantTransaction(tenant, (tx) =>
      tx.edirRuleVersion.findMany({ orderBy: { edirRuleVersionId: "asc" } }),
    ),
    configuration,
  );
  // Configuration establishment must also leave human governance content unchanged.
  const setupPrefix = `${root}/${c.setupWorkspace}/bylaws`;
  const setupDraft = await call(setupPrefix, "POST", initial, cookie, 201),
    setupId = `${setupPrefix}/${setupDraft.bylawVersionId}`;
  const unchanged = await call(setupId);
  await call(
    `${root}/${c.setupWorkspace}/rules`,
    "POST",
    { effectiveDate: today },
    cookie,
    201,
  );
  assert.deepEqual(await call(setupId), unchanged);
  assert.equal(await prisma.edirBylawVersion.count(), 0);
  assert.equal(await prisma.edirBylawHistory.count(), 0);
  await withTenantTransaction(c.otherTenant, async (tx) => {
    assert.equal(
      await tx.edirBylawVersion.count({
        where: { bylawVersionId: draft.bylawVersionId },
      }),
      0,
    );
    assert.equal(await tx.edirBylawHistory.count(), 0);
  });
  await assert.rejects(
    withTenantTransaction(c.otherTenant, (tx) =>
      tx.edirBylawVersion.create({
        data: {
          tenantId: c.otherTenant,
          edirWorkspaceId: workspace,
          versionNo: 99,
          ...initial,
          createdByUserId: c.user,
        },
      }),
    ),
  );
  await assert.rejects(
    withTenantTransaction(c.otherTenant, (tx) =>
      tx.edirBylawHistory.create({
        data: {
          tenantId: c.otherTenant,
          edirWorkspaceId: workspace,
          bylawVersionId: draft.bylawVersionId,
          revision: 1,
          action: "DRAFT_UPDATED",
          actorUserId: c.user,
        },
      }),
    ),
  );
  await assert.rejects(
    withTenantTransaction(tenant, (tx) =>
      tx.edirBylawVersion.update({
        where: { bylawVersionId: draft.bylawVersionId },
        data: { body: "Forged history" },
      }),
    ),
  );
  try {
    await withTenantTransaction(tenant, (tx) =>
      tx.edirBylawVersion.deleteMany({ where: { tenantId: tenant } }),
    );
  } catch {
    /* Grant denial or RLS zero rows both preserve records. */
  }
  try {
    await withTenantTransaction(tenant, (tx) =>
      tx.edirBylawHistory.deleteMany({ where: { tenantId: tenant } }),
    );
  } catch {
    /* Grant denial or RLS zero rows both preserve records. */
  }
  try {
    await withTenantTransaction(tenant, (tx) =>
      tx.edirBylawHistory.updateMany({
        where: { tenantId: tenant },
        data: { action: "FORGED" },
      }),
    );
  } catch {
    /* Append-only enforcement. */
  }
  assert.equal((await call(id)).body, edited.body);
  assert.equal((await call(id)).history.length, 4);
  await withTenantTransaction(tenant, async (tx) => {
    assert.equal(await tx.equbWorkspace.count(), 0);
    assert.equal(await tx.auditTrustEvent.count(), 0);
    const audit = await tx.auditAuditEvent.findMany({
      where: { resourceType: "EDIR_BYLAW_VERSION" },
    });
    assert(
      audit.every(
        (a) =>
          a.actorUserId === c.user &&
          a.effectiveActorUserId === c.user &&
          JSON.stringify(a.contextJson) === "{}",
      ),
    );
  });
  console.log(
    "[PASS] Bylaw version order/concurrency, revision conflicts, immutable adoption/history, exclusive dates, config independence, permissions/scope/tenant/ProductAccess, runtime RLS and audit/history rollback.",
  );
}
