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
  const fixture = await createWorkspaceFixtures(),
    app = await NestFactory.create(AppModule, {
      logger: false,
      bodyParser: false,
    });
  const authIds: string[] = [],
    tenants: string[] = [];
  let revokedAudit = false;
  try {
    await app.listen(0, "127.0.0.1");
    async function identity() {
      const email = `q04-${randomUUID()}@example.test`,
        password = `Q04-${randomUUID()}!`;
      const result = await auth.api.signUpEmail({
        body: { email, password, name: "Q04 test" },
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
      other = await identity();
    const ua = await fixture.user(a.id),
      ub = await fixture.user(b.id),
      uo = await fixture.user(other.id);
    const ta = await fixture.tenant(),
      tb = await fixture.tenant();
    tenants.push(ta, tb);
    const aa = await fixture.access(ua, ta),
      ab = await fixture.access(ub, tb),
      ao = await fixture.access(uo, ta);
    await fixture.entitlement(ta, "EQUB");
    await fixture.entitlement(tb, "EQUB");
    const roles: Record<string, string> = {};
    for (const code of [
      "EQUB_WORKSPACE_READ",
      "EQUB_WORKSPACE_CREATE",
      "EQUB_CYCLE_CREATE",
      "EQUB_CYCLE_CONFIGURE",
      "EQUB_CYCLE_READ",
      "EQUB_PARTICIPATION_READ",
      "EQUB_PARTICIPATION_CREATE",
      "EQUB_CYCLE_ACTIVATE",
      "PERSON_READ",
      "PERSON_CREATE",
    ]) {
      const grant = await fixture.grant(ua, code, ta, aa);
      roles[code] = grant.role;
      await fixture.grant(ub, code, tb, ab);
      if (code.startsWith("PERSON_"))
        for (const tenant of [ta, tb])
          await fixture.scope(tenant, async () => {
            await fixture.admin.query(
              "UPDATE platform.role SET domain_scope='SHARED' WHERE tenant_id=$1 AND role_id IN (SELECT rp.role_id FROM platform.role_permission rp JOIN platform.permission p USING(permission_id) WHERE p.permission_code=$2)",
              [tenant, code],
            );
            await fixture.admin.query(
              "UPDATE platform.role_assignment a SET domain_scope=r.domain_scope FROM platform.role r WHERE a.role_id=r.role_id AND r.tenant_id=$1 AND r.domain_scope='SHARED'",
              [tenant],
            );
          });
    }
    for (const code of ["EDIR_WORKSPACE_ACCESS", "EQUB_WORKSPACE_ACCESS"])
      await fixture.grant(uo, code, ta, ao);
    await fixture.grant(uo, "PLATFORM_ACCESS");
    async function http(
      path: string,
      method = "GET",
      body?: unknown,
      expected = 200,
      cookie = a.cookie,
    ) {
      const response = await fetch(`${await app.getUrl()}${path}`, {
        method,
        headers: {
          cookie,
          "content-type": "application/json",
          "x-person-id": ub,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      assert.equal(
        response.status,
        expected,
        `${method} ${path}: ${await response.clone().text()}`,
      );
      assert.equal(response.headers.get("cache-control"), "no-store");
      return response.json();
    }
    const base = `/api/equb/tenants/${ta}/workspaces`;
    const wa = await http(base, "POST", { name: "Q04 Equb" }, 201),
      wb = await http(
        `/api/equb/tenants/${tb}/workspaces`,
        "POST",
        { name: "Other Equb" },
        201,
        b.cookie,
      );
    const rules = {
      contributionAmount: "100",
      currency: "ETB",
      frequencyCode: "WEEKLY",
      durationPeriods: 10,
      memberCapacity: 3,
      selectionMethod: "ROTATION",
      paymentMethods: ["CASH"],
    };
    async function cycle(configuration = rules, ready = true) {
      const c = await http(
        `${base}/${wa.equbWorkspaceId}/cycles`,
        "POST",
        { name: "Cycle", rules: configuration },
        201,
      );
      const path = `${base}/${wa.equbWorkspaceId}/cycles/${c.equbCycleId}`;
      if (ready) await http(`${path}/ready`, "POST", {}, 201);
      return { c, path };
    }
    async function person(name: string, tenant = ta, cookie = a.cookie) {
      return http(
        `/api/platform/tenants/${tenant}/persons`,
        "POST",
        { givenName: name },
        201,
        cookie,
      );
    }
    const pa = await person("First"),
      pa2 = await person("Second"),
      pb = await person("Foreign", tb, b.cookie);
    const draft = await cycle(rules, false);
    await http(
      `${draft.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 2 },
      201,
    );
    assert.equal((await http(draft.path)).lifecycleStatus, "DRAFT");
    const single = await cycle();
    for (const path of [
      `${single.path}/participants`,
      `${single.path}/activate`,
    ]) {
      await http(
        path,
        path.endsWith("activate") ? "POST" : "GET",
        path.endsWith("activate") ? {} : undefined,
        401,
        "",
      );
      await http(
        path,
        path.endsWith("activate") ? "POST" : "GET",
        path.endsWith("activate") ? {} : undefined,
        403,
        other.cookie,
      );
    }
    async function role(code: string, status: string) {
      await fixture.scope(ta, async () => {
        await fixture.admin.query(
          "UPDATE platform.role SET status=$1 WHERE role_id=$2",
          [status, roles[code]],
        );
      });
    }
    await role("EQUB_PARTICIPATION_CREATE", "INACTIVE");
    await http(
      `${single.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 1 },
      403,
    );
    await role("EQUB_PARTICIPATION_CREATE", "ACTIVE");
    await role("EQUB_CYCLE_ACTIVATE", "INACTIVE");
    await http(`${single.path}/activate`, "POST", {}, 403);
    await role("EQUB_CYCLE_ACTIVATE", "ACTIVE");
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant_access SET access_status='INACTIVE' WHERE tenant_access_id=$1",
        [aa],
      );
    });
    await http(
      `${single.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 1 },
      403,
    );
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
    await http(`${single.path}/activate`, "POST", {}, 403);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "UPDATE platform.tenant SET lifecycle_status='ACTIVE' WHERE tenant_id=$1",
        [ta],
      );
    });
    await http(`${single.path}/activate`, "POST", {}, 409);
    assert.equal(
      (await http(`${single.path}/activation-readiness`)).ready,
      false,
    );
    for (const userId of [pb.userId, randomUUID()])
      await http(
        `${single.path}/participants`,
        "POST",
        { userId, participationNo: 1 },
        404,
      );
    await http(
      `${base}/${wb.equbWorkspaceId}/cycles/${single.c.equbCycleId}/participants`,
      "GET",
      undefined,
      404,
    );
    await http(
      `${base}/${wa.equbWorkspaceId}/cycles/${randomUUID()}/participants`,
      "GET",
      undefined,
      404,
    );
    await http(
      `${single.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 0 },
      400,
    );
    await http(
      `${single.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 1, tenantId: tb },
      400,
    );
    const enrolled = await http(
      `${single.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 1 },
      201,
    );
    await http(
      `${single.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 2 },
      409,
    );
    await http(
      `${single.path}/participants`,
      "POST",
      { userId: pa2.userId, participationNo: 1 },
      409,
    );
    await http(
      `${single.path}/participants`,
      "POST",
      { userId: pa2.userId, participationNo: 2 },
      201,
    );
    await http(
      `${single.path}/participants/${randomUUID()}`,
      "GET",
      undefined,
      404,
    );
    const otherCycle = await cycle();
    await http(
      `${otherCycle.path}/participants/${enrolled.cycleParticipationId}`,
      "GET",
      undefined,
      404,
    );
    assert.equal(
      (await http(`${otherCycle.path}/participants`)).items.length,
      0,
    );
    assert.equal(
      (
        await http(
          `${single.path}/participants/${enrolled.cycleParticipationId}`,
        )
      ).userId,
      pa.userId,
    );
    assert.equal(
      (await http(`${single.path}/activation-readiness`)).ready,
      true,
    );
    const before = await http(single.path);
    const active = await http(`${single.path}/activate`, "POST", {}, 201);
    assert.equal(active.lifecycleStatus, "ACTIVE");
    assert.deepEqual(active.snapshot, before.snapshot);
    const activeSwap = await http(
      `${single.path}/participants/${enrolled.cycleParticipationId}/position`,
      "PUT",
      { participationNo: 2 },
    );
    assert.equal(activeSwap.participationNo, 2);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        `INSERT INTO equb.payout (
          tenant_id, equb_cycle_id, period, amount, status,
          winner_position, winner_member_id, selected_at, selected_by, selection_method
        ) VALUES ($1, $2, 1, 100, 'SELECTED', 2, $3, NOW(), $3, 'ROTATION')`,
        [ta, single.c.equbCycleId, pa.userId],
      );
    });
    await http(
      `${single.path}/participants/${enrolled.cycleParticipationId}/position`,
      "PUT",
      { participationNo: 1 },
      409,
    );
    await http(`${single.path}/activate`, "POST", {}, 409);
    await http(
      `${single.path}/participants`,
      "POST",
      { userId: pa2.userId, participationNo: 2 },
      409,
    );
    await http(`${single.path}/configuration`, "POST", { rules }, 409);
    const multi = await cycle({
      ...rules,
      allowMultiplePositions: true,
    } as typeof rules);
    for (const participationNo of [1, 2, 3])
      await http(
        `${multi.path}/participants`,
        "POST",
        { userId: pa.userId, participationNo },
        201,
      );
    const multiRoster = await http(`${multi.path}/participants`);
    assert.equal(multiRoster.items.length, 3, "Every position is a separate roster row.");
    assert.equal(new Set(multiRoster.items.map((row: { cycleParticipationId: string }) => row.cycleParticipationId)).size, 3);
    assert(multiRoster.items.every((row: { personName: string; expectedContributions: string; recordedContributions: string; outstandingAmount: string; payoutStatus: string }) => row.personName === "First" && Number(row.expectedContributions) === 0 && Number(row.recordedContributions) === 0 && Number(row.outstandingAmount) === 0 && row.payoutStatus === "NOT_SCHEDULED"));
    const sameMemberPositions = multiRoster.items.filter((row: { userId: string }) => row.userId === pa.userId);
    assert.equal(sameMemberPositions.length, 3, "One member may hold multiple positions when cycle rules allow it.");
    assert.deepEqual(await http(`${multi.path}/participants/${sameMemberPositions[0].cycleParticipationId}/contributions`), []);
    await http(
      `${multi.path}/participants`,
      "POST",
      { userId: pa2.userId, participationNo: 4 },
      409,
    );
    assert.equal(
      (await http(`${multi.path}/activation-readiness`)).positionCount,
      3,
    );
    await http(`${multi.path}/participants/${sameMemberPositions[0].cycleParticipationId}/position`, "PUT", { participationNo: 4 }, 200);
    await http(`${multi.path}/participants/${sameMemberPositions[1].cycleParticipationId}`, "DELETE", undefined, 200);
    const afterRosterUpdate = await http(`${multi.path}/participants`);
    assert.equal(afterRosterUpdate.items.find((row: { cycleParticipationId: string }) => row.cycleParticipationId === sameMemberPositions[0].cycleParticipationId).participationNo, 4);
    assert.equal(afterRosterUpdate.items.find((row: { cycleParticipationId: string }) => row.cycleParticipationId === sameMemberPositions[1].cycleParticipationId).currentStatus, "WITHDRAWN");
    assert.equal((await http(`${multi.path}/activation-readiness`)).positionCount, 2);
    const statuses = await Promise.all(
      [1, 2].map(
        async () =>
          (
            await fetch(`${await app.getUrl()}${multi.path}/activate`, {
              method: "POST",
              headers: { cookie: a.cookie, "content-type": "application/json" },
              body: "{}",
            })
          ).status,
      ),
    );
    assert.deepEqual(statuses.sort(), [201, 409]);
    const emptyDraft = await cycle(rules, false);
    await http(`${emptyDraft.path}/activate`, "POST", {}, 409);
    const invalid = await cycle();
    await http(
      `${invalid.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 1 },
      201,
    );
    await withTenantTransaction(ta, (tx) =>
      tx.platformUserAccount.update({
        where: { userId: pa.userId },
        data: { accountStatus: "INACTIVE" },
      }),
    );
    await http(`${invalid.path}/activate`, "POST", {}, 409);
    await withTenantTransaction(ta, (tx) =>
      tx.platformUserAccount.update({
        where: { userId: pa.userId },
        data: { accountStatus: "ACTIVE" },
      }),
    );
    // Corrupt/legacy configuration must not be accepted as activation-ready.
    const corrupt = await cycle(rules, false);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "DELETE FROM equb.cycle_rule_snapshot WHERE equb_cycle_id=$1",
        [corrupt.c.equbCycleId],
      );
      await fixture.admin.query(
        "UPDATE equb.cycle SET lifecycle_status='READY' WHERE equb_cycle_id=$1",
        [corrupt.c.equbCycleId],
      );
    });
    await http(`${corrupt.path}/activate`, "POST", {}, 409);
    const malformed = await cycle(rules, false);
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "DELETE FROM equb.cycle_rule_snapshot WHERE equb_cycle_id=$1",
        [malformed.c.equbCycleId],
      );
      await fixture.admin.query(
        "INSERT INTO equb.cycle_rule_snapshot(tenant_id,equb_cycle_id,version_no,contribution_amount,frequency_code,selection_method,rule_payload) VALUES($1,$2,1,100,'WEEKLY','ROTATION','{}')",
        [ta, malformed.c.equbCycleId],
      );
      await fixture.admin.query(
        "UPDATE equb.cycle SET lifecycle_status='READY' WHERE equb_cycle_id=$1",
        [malformed.c.equbCycleId],
      );
    });
    await http(`${malformed.path}/activate`, "POST", {}, 409);
    const over = await cycle({ ...rules, memberCapacity: 1 });
    await http(
      `${over.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 1 },
      201,
    );
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "INSERT INTO equb.cycle_participation(tenant_id,equb_cycle_id,user_id,participation_no,current_status) VALUES($1,$2,$3,2,'ACTIVE')",
        [ta, over.c.equbCycleId, pa2.userId],
      );
    });
    await http(`${over.path}/activate`, "POST", {}, 409);
    const prohibited = await cycle();
    await http(
      `${prohibited.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 1 },
      201,
    );
    await fixture.scope(ta, async () => {
      await fixture.admin.query(
        "INSERT INTO equb.cycle_participation(tenant_id,equb_cycle_id,user_id,participation_no,current_status) VALUES($1,$2,$3,2,'ACTIVE')",
        [ta, prohibited.c.equbCycleId, pa.userId],
      );
    });
    await http(`${prohibited.path}/activate`, "POST", {}, 409);
    const race = await cycle({ ...rules, memberCapacity: 1 });
    const enrollStatuses = await Promise.all(
      [pa.userId, pa2.userId].map(
        async (userId, i) =>
          (
            await fetch(`${await app.getUrl()}${race.path}/participants`, {
              method: "POST",
              headers: { cookie: a.cookie, "content-type": "application/json" },
              body: JSON.stringify({ userId, participationNo: i + 1 }),
            })
          ).status,
      ),
    );
    assert.deepEqual(enrollStatuses.sort(), [201, 409]);
    await assert.rejects(
      withTenantTransaction(ta, (tx) =>
        tx.equbCycleParticipation.create({
          data: {
            tenantId: ta,
            equbCycleId: otherCycle.c.equbCycleId,
            userId: pb.userId,
            participationNo: 1,
            currentStatus: "ACTIVE",
          },
        }),
      ),
    );
    await assert.rejects(
      withTenantTransaction(tb, (tx) =>
        tx.equbCycleParticipation.create({
          data: {
            tenantId: tb,
            equbCycleId: otherCycle.c.equbCycleId,
            userId: pb.userId,
            participationNo: 1,
            currentStatus: "ACTIVE",
          },
        }),
      ),
    );
    assert.equal(await prisma.equbCycleParticipation.count(), 0);
    await withTenantTransaction(tb, async (tx) =>
      assert.equal(await tx.equbCycleParticipation.count(), 0),
    );
    await assert.rejects(
      withTenantTransaction(ta, (tx) =>
        tx.equbCycleRuleSnapshot.create({
          data: {
            tenantId: ta,
            equbCycleId: single.c.equbCycleId,
            versionNo: 2,
            contributionAmount: "100",
            frequencyCode: "WEEKLY",
            selectionMethod: "ROTATION",
            rulePayload: rules,
          },
        }),
      ),
    );
    const rollback = await cycle();
    await fixture.admin.query(
      "REVOKE INSERT ON audit.audit_event FROM biquedir_app",
    );
    revokedAudit = true;
    await http(
      `${rollback.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 1 },
      500,
    );
    await fixture.admin.query(
      "GRANT INSERT ON audit.audit_event TO biquedir_app",
    );
    revokedAudit = false;
    assert.equal((await http(`${rollback.path}/participants`)).items.length, 0);
    await withTenantTransaction(ta, async (tx) =>
      assert.equal(
        await tx.equbParticipationHistory.count({
          where: {
            cycleParticipationRef: { equbCycleId: rollback.c.equbCycleId },
          },
        }),
        0,
      ),
    );
    await http(
      `${rollback.path}/participants`,
      "POST",
      { userId: pa.userId, participationNo: 1 },
      201,
    );
    await fixture.admin.query(
      "REVOKE INSERT ON audit.audit_event FROM biquedir_app",
    );
    revokedAudit = true;
    await http(`${rollback.path}/activate`, "POST", {}, 500);
    await fixture.admin.query(
      "GRANT INSERT ON audit.audit_event TO biquedir_app",
    );
    revokedAudit = false;
    assert.equal((await http(rollback.path)).lifecycleStatus, "READY");
    await withTenantTransaction(ta, async (tx) => {
      const events = await tx.auditAuditEvent.findMany({
        where: {
          action: {
            in: ["EQUB_PARTICIPATION_ENROLLED", "EQUB_CYCLE_ACTIVATED"],
          },
        },
      });
      assert(events.length);
      for (const event of events) {
        assert.equal(event.actorUserId, ua);
        assert.equal(event.effectiveActorUserId, ua);
        assert(!JSON.stringify(event.contextJson).includes("givenName"));
      }
      for (const n of [
        await tx.equbContributionScheduleItem.count(),
        await tx.financePayment.count(),
        await tx.financeObligationIdentity.count(),
        await tx.equbSelectionResult.count(),
        await tx.equbTurnAssignment.count(),
        await tx.equbPayoutAuthorization.count(),
        await tx.equbPayoutFulfillment.count(),
        await tx.edirMembership.count(),
      ])
        assert.equal(n, 0);
    });
    console.log(
      "[PASS] Q04 enrollment, position capacity, multiple positions, activation below/at capacity, identity/scope/security/RLS, frozen configuration, history/audit rollback and no downstream side effects.",
    );
  } finally {
    await app.close();
    if (revokedAudit)
      await fixture.admin.query(
        "GRANT INSERT ON audit.audit_event TO biquedir_app",
      );
    for (const tenant of tenants)
      await fixture.scope(tenant, async () => {
        for (const table of [
          "audit.audit_event",
          "equb.payout",
          "equb.participation_history",
          "equb.cycle_participation",
          "equb.cycle_rule_snapshot",
          "equb.cycle",
          "equb.template",
          "equb.workspace",
          "platform.user_account",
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
