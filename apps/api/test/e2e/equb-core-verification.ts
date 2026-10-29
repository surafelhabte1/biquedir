import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { auth } from "@biquedir/auth";
import {
  prisma,
  withTenantTransaction,
  disconnectDatabase,
} from "@biquedir/database";
import { AppModule } from "../../src/app.module.js";
import { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";

async function main() {
  const fixture = await createWorkspaceFixtures();
  const authIds: string[] = [],
    tenantIds: string[] = [];
  const app = await NestFactory.create(AppModule, {
    logger: false,
    bodyParser: false,
  });
  const rules = {
    contributionAmount: "125.2500",
    currency: "ETB",
    frequencyCode: "EVERY_TEN_DAYS",
    frequencyIntervalDays: 10,
    durationPeriods: 12,
    expectedTurnCount: 12,
    memberCapacity: 12,
    selectionMethod: "AGREED_ROTATION",
    paymentMethods: ["CASH", "BANK"],
    sessionSchedule: "Every tenth day",
    venue: "Hall",
    eligibilityRules: "Approved by organizers",
    missedContributionRules: "Review before next period",
    penalties: "Document agreed correction",
    drawOrderRules: "Agreed order",
    payoutConditions: "Verified collection",
    hospitalityContribution: "5",
    cycleCompletionRules: "All turns and reconciliation complete",
  };
  let auditFailureInstalled = false;
  try {
    await app.listen(0, "127.0.0.1");
    async function identity() {
      const email = `equb-${randomUUID()}@example.test`,
        password = `Equb-${randomUUID()}!`;
      const result = await auth.api.signUpEmail({
        body: { email, password, name: "EQUB verification" },
      });
      authIds.push(result.user.id);
      const response = await auth.api.signInEmail({
        body: { email, password },
        asResponse: true,
      });
      return {
        id: result.user.id,
        cookie: response.headers
          .getSetCookie()
          .map((value) => value.split(";")[0])
          .join("; "),
      };
    }
    const a = await identity(),
      b = await identity(),
      unrelated = await identity(),
      missing = await identity();
    const ua = await fixture.user(a.id),
      ub = await fixture.user(b.id),
      uu = await fixture.user(unrelated.id);
    const ta = await fixture.tenant(),
      tb = await fixture.tenant();
    tenantIds.push(ta, tb);
    const aa = await fixture.access(ua, ta),
      ab = await fixture.access(ub, tb),
      au = await fixture.access(uu, ta);
    const permissions = [
      "EQUB_WORKSPACE_READ",
      "EQUB_WORKSPACE_CREATE",
      "EQUB_TEMPLATE_READ",
      "EQUB_TEMPLATE_CREATE",
      "EQUB_CYCLE_READ",
      "EQUB_CYCLE_CREATE",
      "EQUB_CYCLE_CONFIGURE",
    ];
    const grants: Record<string, { role: string; assignment: string }> = {};
    async function request(
      tenant: string,
      path: string,
      method = "GET",
      body?: unknown,
      cookie = a.cookie,
      expected = 200,
    ) {
      const response = await fetch(
        `${await app.getUrl()}/api/equb/tenants/${tenant}/workspaces${path}`,
        {
          method,
          headers: {
            cookie,
            "content-type": "application/json",
            "x-user-id": b.id,
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        },
      );
      assert.equal(
        response.status,
        expected,
        `${method} ${path}: ${await response.clone().text()}`,
      );
      assert.equal(response.headers.get("cache-control"), "no-store");
      return response.json();
    }
    await request(ta, "", "GET", undefined, "", 401);
    await request(ta, "", "POST", { name: "Denied" }, "", 401);
    await request(ta, "", "GET", undefined, missing.cookie, 403);
    await request(ta, "", "GET", undefined, a.cookie, 403);
    for (const permission of permissions) {
      grants[permission] = await fixture.grant(ua, permission, ta, aa);
      await fixture.grant(ub, permission, tb, ab);
    }
    await request(ta, "", "GET", undefined, a.cookie, 403); // no ProductAccess
    await fixture.entitlement(ta, "EQUB");
    await fixture.entitlement(tb, "EQUB");
    for (const permission of [
      "EQUB_WORKSPACE_ACCESS",
      "EDIR_WORKSPACE_ACCESS",
      "PERSON_READ",
      "PERSON_CREATE",
    ])
      await fixture.grant(uu, permission, ta, au);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET domain_scope='SHARED' WHERE tenant_id=$1 AND role_id IN (SELECT role_id FROM platform.role_assignment WHERE user_id=$2) AND role_id IN (SELECT rp.role_id FROM platform.role_permission rp JOIN platform.permission p USING(permission_id) WHERE p.permission_code LIKE 'PERSON_%')",
        [ta, uu],
      );
      await fixture.admin.query(
        "UPDATE platform.role_assignment a SET domain_scope=r.domain_scope FROM platform.role r WHERE a.role_id=r.role_id AND a.user_id=$1 AND r.domain_scope='SHARED'",
        [uu],
      );
    });
    await fixture.grant(uu, "PLATFORM_ACCESS");
    await request(ta, "", "GET", undefined, unrelated.cookie, 403);
    await request(ta, "", "POST", { name: "Denied" }, unrelated.cookie, 403);
    for (const permission of permissions) {
      await fixture.scope(ta, async () => {
        await fixture.admin.query(
          "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
          [grants[permission].role],
        );
      });
      const path = permission.includes("TEMPLATE")
        ? `/${randomUUID()}/templates`
        : permission.includes("CYCLE")
          ? `/${randomUUID()}/cycles${permission.endsWith("CONFIGURE") ? `/${randomUUID()}/ready` : ""}`
          : "";
      await request(
        ta,
        path,
        permission.endsWith("READ") ? "GET" : "POST",
        permission.endsWith("READ") ? undefined : {},
        a.cookie,
        403,
      );
      await fixture.scope(ta, async () => {
        await fixture.admin.query(
          "UPDATE platform.role SET status='ACTIVE' WHERE role_id=$1",
          [grants[permission].role],
        );
      });
    }
    for (const change of [
      "UPDATE platform.tenant_access SET access_status='INACTIVE' WHERE tenant_access_id=$1",
      "UPDATE platform.tenant_access SET effective_to=now()-interval '1 minute' WHERE tenant_access_id=$1",
    ]) {
      await fixture.scope(ta, async () => {
        await fixture.admin.query(change, [aa]);
      });
      await request(ta, "", "GET", undefined, a.cookie, 403);
      await fixture.scope(ta, async () => {
        await fixture.admin.query(
          "UPDATE platform.tenant_access SET access_status='ACTIVE',effective_to=NULL WHERE tenant_access_id=$1",
          [aa],
        );
      });
    }
    await fixture.admin.query(
      "UPDATE platform.user_account SET account_status='INACTIVE' WHERE user_id=$1",
      [ua],
    );
    await request(ta, "", "GET", undefined, a.cookie, 403);
    await fixture.admin.query(
      "UPDATE platform.user_account SET account_status='ACTIVE' WHERE user_id=$1",
      [ua],
    );
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='SUSPENDED' WHERE tenant_id=$1",
      [ta],
    );
    await request(ta, "", "GET", undefined, a.cookie, 403);
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='ACTIVE' WHERE tenant_id=$1",
      [ta],
    );
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant_product_access SET enabled=false WHERE tenant_id=$1 AND product_code='EQUB'",
        [ta],
      );
    });
    await request(ta, "", "GET", undefined, a.cookie, 403);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant_product_access SET enabled=true WHERE tenant_id=$1",
        [ta],
      );
    });
    await request(
      ta,
      "",
      "POST",
      { name: "Injected", tenantId: tb },
      a.cookie,
      400,
    );
    await request(ta, "?limit=100", "GET", undefined, a.cookie, 400);
    const wa = await request(
      ta,
      "",
      "POST",
      {
        name: "Configured EQUB",
        profile: {
          venue: "Hall",
          sessionSchedule: "Ten-day schedule",
          description: "Operating profile",
        },
      },
      a.cookie,
      201,
    );
    const wb = await request(
      tb,
      "",
      "POST",
      { name: "Tenant B" },
      b.cookie,
      201,
    );
    const wa2 = await request(
      ta,
      "",
      "POST",
      { name: "Other EQUB" },
      a.cookie,
      201,
    );
    assert.equal(
      (await request(ta, `/${wa.equbWorkspaceId}`)).profile.venue,
      "Hall",
    );
    await fixture.grant(uu, "EQUB_WORKSPACE_READ", ta, au);
    assert.equal(
      (await request(ta, "", "GET", undefined, unrelated.cookie))
        .canCreateWorkspace,
      false,
    );
    assert.deepEqual(
      (
        await request(
          ta,
          `/${wa.equbWorkspaceId}`,
          "GET",
          undefined,
          unrelated.cookie,
        )
      ).allowedActions.filter((code: string) => code.startsWith("EQUB_")),
      [],
    );
    await request(
      ta,
      `/${wa.equbWorkspaceId}/cycles`,
      "GET",
      undefined,
      unrelated.cookie,
      403,
    );
    const page = await request(ta, "?limit=1");
    assert.equal(page.items.length, 1);
    assert(page.nextCursor);
    assert.equal(
      (await request(ta, `?limit=1&cursor=${page.nextCursor}`)).items.length,
      1,
    );
    await request(
      tb,
      `/${wb.equbWorkspaceId}`,
      "GET",
      undefined,
      a.cookie,
      403,
    );
    await request(
      ta,
      `/${wb.equbWorkspaceId}`,
      "GET",
      undefined,
      a.cookie,
      404,
    );
    const template = await request(
      ta,
      `/${wa.equbWorkspaceId}/templates`,
      "POST",
      { name: "Reusable", rules },
      a.cookie,
      201,
    );
    const otherTemplate = await request(
      ta,
      `/${wa2.equbWorkspaceId}/templates`,
      "POST",
      { name: "Other", rules },
      a.cookie,
      201,
    );
    const foreignTemplate = await request(
      tb,
      `/${wb.equbWorkspaceId}/templates`,
      "POST",
      { name: "Foreign", rules },
      b.cookie,
      201,
    );
    for (const templateId of [
      otherTemplate.equbTemplateId,
      foreignTemplate.equbTemplateId,
    ])
      await request(
        ta,
        `/${wa.equbWorkspaceId}/cycles`,
        "POST",
        { name: "Bad parent", templateId },
        a.cookie,
        404,
      );
    for (const invalid of [
      { ...rules, contributionAmount: "0" },
      { ...rules, contributionAmount: "1.12345" },
      { ...rules, expectedTurnCount: 0 },
      { ...rules, durationPeriods: undefined, expectedTurnCount: undefined },
      { ...rules, extra: true },
    ]) {
      await request(
        ta,
        `/${wa.equbWorkspaceId}/cycles`,
        "POST",
        { name: "Invalid", rules: invalid },
        a.cookie,
        400,
      );
    }
    await request(
      ta,
      `/${wa.equbWorkspaceId}/cycles`,
      "POST",
      {
        name: "Invalid dates",
        rules,
        startsOn: "2026-10-02",
        endsOn: "2026-10-01",
      },
      a.cookie,
      400,
    );
    await request(
      ta,
      `/${wa.equbWorkspaceId}/cycles`,
      "POST",
      { name: "Ambiguous", rules, templateId: template.equbTemplateId },
      a.cookie,
      400,
    );
    const draft = await request(
      ta,
      `/${wa.equbWorkspaceId}/cycles`,
      "POST",
      { name: "Independent cycle", rules },
      a.cookie,
      201,
    );
    assert.equal(draft.lifecycleStatus, "DRAFT");
    assert.equal(draft.equbTemplateId, undefined);
    assert.deepEqual(draft.snapshot.rules, rules);
    const reused = await request(
      ta,
      `/${wa.equbWorkspaceId}/cycles`,
      "POST",
      { name: "Reused", templateId: template.equbTemplateId },
      a.cookie,
      201,
    );
    assert.deepEqual(reused.snapshot.rules, rules);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
        [grants.EQUB_TEMPLATE_READ.role],
      );
    });
    await request(
      ta,
      `/${wa.equbWorkspaceId}/cycles`,
      "POST",
      { name: "No template authority", templateId: template.equbTemplateId },
      a.cookie,
      403,
    );
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='ACTIVE' WHERE role_id=$1",
        [grants.EQUB_TEMPLATE_READ.role],
      );
    });
    await request(
      ta,
      `/${wa2.equbWorkspaceId}/cycles/${draft.equbCycleId}`,
      "GET",
      undefined,
      a.cookie,
      404,
    );
    const revised = await request(
      ta,
      `/${wa.equbWorkspaceId}/cycles/${draft.equbCycleId}/configuration`,
      "POST",
      { rules: { ...rules, contributionAmount: "200" } },
      a.cookie,
      201,
    );
    assert.equal(revised.snapshot.versionNo, 2);
    await withTenantTransaction(ta, async (tx) => {
      const versions = await tx.equbCycleRuleSnapshot.findMany({
        where: { equbCycleId: draft.equbCycleId },
        orderBy: { versionNo: "asc" },
      });
      assert.equal(versions.length, 2);
      assert.equal(versions[0].contributionAmount.toString(), "125.25");
    });
    await assert.rejects(
      withTenantTransaction(ta, (tx) =>
        tx.equbCycleRuleSnapshot.updateMany({
          where: { equbCycleId: draft.equbCycleId },
          data: { versionNo: 3 },
        }),
      ),
    );
    await assert.rejects(
      withTenantTransaction(ta, (tx) =>
        tx.equbTemplate.update({
          where: { equbTemplateId: template.equbTemplateId },
          data: { configurationJson: rules },
        }),
      ),
    );
    await assert.rejects(
      withTenantTransaction(ta, (tx) =>
        tx.equbTemplate.create({
          data: {
            tenantId: ta,
            equbWorkspaceId: wb.equbWorkspaceId,
            name: "Forged",
            status: "ACTIVE",
            configurationJson: rules,
          },
        }),
      ),
    );
    await assert.rejects(
      withTenantTransaction(ta, (tx) =>
        tx.equbCycle.create({
          data: {
            tenantId: ta,
            equbWorkspaceId: wa.equbWorkspaceId,
            equbTemplateId: otherTemplate.equbTemplateId,
            name: "Forged",
            lifecycleStatus: "DRAFT",
          },
        }),
      ),
    );
    await assert.rejects(
      withTenantTransaction(tb, (tx) =>
        tx.equbWorkspace.create({
          data: { tenantId: ta, name: "Wrong tenant" },
        }),
      ),
    );
    await assert.rejects(
      withTenantTransaction(tb, (tx) =>
        tx.equbCycleRuleSnapshot.create({
          data: {
            tenantId: tb,
            equbCycleId: draft.equbCycleId,
            versionNo: 1,
            contributionAmount: "1",
            frequencyCode: "WEEKLY",
            selectionMethod: "ROTATION",
          },
        }),
      ),
    );
    for (const versionNo of [0, 2])
      await assert.rejects(
        withTenantTransaction(ta, (tx) =>
          tx.equbCycleRuleSnapshot.create({
            data: {
              tenantId: ta,
              equbCycleId: draft.equbCycleId,
              versionNo,
              contributionAmount: "1",
              frequencyCode: "WEEKLY",
              selectionMethod: "ROTATION",
            },
          }),
        ),
      );
    await assert.rejects(
      withTenantTransaction(ta, (tx) =>
        tx.equbCycleRuleSnapshot.create({
          data: {
            tenantId: ta,
            equbCycleId: draft.equbCycleId,
            versionNo: 3,
            expectedTurnCount: 0,
            contributionAmount: "1",
            frequencyCode: "WEEKLY",
            selectionMethod: "ROTATION",
          },
        }),
      ),
    );
    assert.equal(
      await prisma.equbWorkspace.count(),
      0,
      "No tenant context must expose no workspace rows",
    );
    await withTenantTransaction(tb, async (tx) => {
      assert.equal(
        await tx.equbWorkspace.count({
          where: { equbWorkspaceId: wa.equbWorkspaceId },
        }),
        0,
      );
    });
    // Restricted runtime role really is the active application connection.
    const role = await prisma.$queryRaw<
      { rolname: string; rolbypassrls: boolean; rolsuper: boolean }[]
    >`SELECT rolname,rolbypassrls,rolsuper FROM pg_roles WHERE rolname=current_user`;
    assert.equal(role[0].rolname, "biquedir_app");
    assert.equal(role[0].rolbypassrls, false);
    assert.equal(role[0].rolsuper, false);
    const startPath = `/${wa.equbWorkspaceId}/cycles/${draft.equbCycleId}`;
    await request(
      ta,
      `${startPath}/ready`,
      "POST",
      { lifecycleStatus: "ACTIVE" },
      a.cookie,
      400,
    );
    const statuses = await Promise.all(
      [1, 2].map(
        async () =>
          (
            await fetch(
              `${await app.getUrl()}/api/equb/tenants/${ta}/workspaces${startPath}/ready`,
              {
                method: "POST",
                headers: {
                  cookie: a.cookie,
                  "content-type": "application/json",
                },
                body: "{}",
              },
            )
          ).status,
      ),
    );
    assert.deepEqual(statuses.sort(), [201, 409]);
    const ready = await request(ta, startPath);
    assert.equal(ready.lifecycleStatus, "READY");
    assert.equal(ready.snapshot.versionNo, 2);
    await request(
      ta,
      `${startPath}/configuration`,
      "POST",
      { rules },
      a.cookie,
      409,
    );
    assert.equal(
      (
        await fetch(
          `${await app.getUrl()}/api/equb/tenants/${ta}/workspaces${startPath}/start`,
          {
            method: "POST",
            headers: { cookie: a.cookie, "content-type": "application/json" },
            body: "{}",
          },
        )
      ).status,
      404,
    );
    await withTenantTransaction(ta, async (tx) => {
      const events = await tx.auditAuditEvent.findMany({
        where: { domain: "EQUB" },
      });
      assert(events.length > 0);
      for (const event of events) {
        assert.equal(event.actorUserId, ua);
        assert.equal(event.effectiveActorUserId, ua);
        assert(event.correlationId);
      }
      assert.equal(
        events.filter(
          (event) =>
            event.resourceId === draft.equbCycleId &&
            event.action === "EQUB_CYCLE_READY",
        ).length,
        1,
      );
      for (const count of [
        await tx.platformPerson.count(),
        await tx.equbCycleParticipation.count(),
        await tx.equbContributionScheduleItem.count(),
        await tx.equbSession.count(),
        await tx.equbSelectionResult.count(),
        await tx.equbTurnAssignment.count(),
        await tx.equbPayoutAuthorization.count(),
        await tx.equbPayoutFulfillment.count(),
        await tx.equbCycleReconciliation.count(),
        await tx.financeObligationIdentity.count(),
        await tx.financePaymentAllocation.count(),
        await tx.financePayment.count(),
      ])
        assert.equal(count, 0);
    });
    // Revoke only audit INSERT for this rollback check and always restore it.
    await fixture.admin.query(
      "REVOKE INSERT ON audit.audit_event FROM biquedir_app",
    );
    auditFailureInstalled = true;
    await request(ta, "", "POST", { name: "Must roll back" }, a.cookie, 500);
    await request(
      ta,
      `/${wa.equbWorkspaceId}/cycles/${reused.equbCycleId}/ready`,
      "POST",
      {},
      a.cookie,
      500,
    );
    await fixture.admin.query(
      "GRANT INSERT ON audit.audit_event TO biquedir_app",
    );
    auditFailureInstalled = false;
    assert.equal(
      (await request(ta, `/${wa.equbWorkspaceId}/cycles/${reused.equbCycleId}`))
        .lifecycleStatus,
      "DRAFT",
    );
    await withTenantTransaction(ta, async (tx) => {
      assert.equal(
        await tx.equbWorkspace.count({ where: { name: "Must roll back" } }),
        0,
      );
    });
    // Resource-bound authority cannot authorize tenant-wide listing or another workspace.
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.role_assignment SET resource_type='EQUB_WORKSPACE',resource_id=$1 WHERE role_assignment_id=$2",
        [wa.equbWorkspaceId, grants.EQUB_WORKSPACE_READ.assignment],
      );
    });
    await request(ta, "", "GET", undefined, a.cookie, 403);
    await request(ta, `/${wa.equbWorkspaceId}`);
    await request(
      ta,
      `/${wa2.equbWorkspaceId}`,
      "GET",
      undefined,
      a.cookie,
      403,
    );
    console.log(
      "[PASS] EQUB configuration, optional templates, versioning, READY lifecycle, authorization, tenant integrity, RLS, audit and HTTP verification.",
    );
  } finally {
    await app.close();
    if (auditFailureInstalled)
      await fixture.admin.query(
        "GRANT INSERT ON audit.audit_event TO biquedir_app",
      );
    for (const tenant of tenantIds)
      await fixture.scope(tenant, async () => {
        for (const table of [
          "audit.audit_event",
          "equb.cycle_rule_snapshot",
          "equb.cycle",
          "equb.template",
          "equb.workspace",
        ])
          await fixture.admin.query(`DELETE FROM ${table} WHERE tenant_id=$1`, [
            tenant,
          ]);
      });
    await fixture.cleanup(authIds);
    await disconnectDatabase();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
