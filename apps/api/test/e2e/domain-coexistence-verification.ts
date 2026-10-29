import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { auth } from "@biquedir/auth";
import { withTenantTransaction, disconnectDatabase } from "@biquedir/database";
import { AppModule } from "../../src/app.module.js";
import { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";

// Integration proof: independently authorized relationships reuse one P06 identity.
async function main() {
  const fixture = await createWorkspaceFixtures();
  const app = await NestFactory.create(AppModule, {
    logger: false,
    bodyParser: false,
  });
  const authIds: string[] = [];
  let tenant: string | undefined;
  try {
    await app.listen(0, "127.0.0.1");
    const email = `coexist-${randomUUID()}@example.test`,
      password = `Local-${randomUUID()}!`;
    const identity = await auth.api.signUpEmail({
      body: { email, password, name: "Integration fixture" },
    });
    authIds.push(identity.user.id);
    const session = await auth.api.signInEmail({
      body: { email, password },
      asResponse: true,
    });
    const cookie = session.headers
      .getSetCookie()
      .map((v) => v.split(";")[0])
      .join("; ");
    const user = await fixture.user(identity.user.id);
    tenant = await fixture.tenant();
    const access = await fixture.access(user, tenant);
    for (const product of ["EDIR", "EQUB"])
      await fixture.entitlement(tenant, product);
    const roles: Record<string, string> = {};
    for (const code of [
      "PERSON_READ",
      "PERSON_CREATE",
      "EDIR_WORKSPACE_ACCESS",
      "EDIR_WORKSPACE_READ",
      "EDIR_WORKSPACE_CREATE",
      "EDIR_RULES_CONFIGURE",
      "EDIR_MEMBERSHIP_READ",
      "EDIR_MEMBERSHIP_CREATE",
      "EDIR_FAMILY_READ",
      "EDIR_FAMILY_MANAGE",
      "EQUB_WORKSPACE_ACCESS",
      "EQUB_WORKSPACE_READ",
      "EQUB_WORKSPACE_CREATE",
      "EQUB_CYCLE_READ",
      "EQUB_CYCLE_CREATE",
      "EQUB_CYCLE_CONFIGURE",
      "EQUB_PARTICIPATION_READ",
      "EQUB_PARTICIPATION_CREATE",
      "EQUB_CYCLE_ACTIVATE",
    ]) {
      const grant = await fixture.grant(user, code, tenant, access);
      roles[code] = grant.role;
      if (code.startsWith("PERSON_"))
        await fixture.scope(tenant, async () => {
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
    async function call(path: string, body?: unknown, expected = 200) {
      const response = await fetch(`${await app.getUrl()}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { cookie, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      assert.equal(
        response.status,
        expected,
        `${path}: ${await response.clone().text()}`,
      );
      return response.json();
    }
    for (const product of ["EDIR", "EQUB"])
      await call(`/api/platform/context/tenant/${tenant}/${product}`);
    const people = `/api/platform/tenants/${tenant}/persons`;
    const person = await call(people, { givenName: "Shared identity" }, 201);
    const related = await call(
      people,
      { givenName: "Independent relative" },
      201,
    );
    const edir = `/api/edir/tenants/${tenant}/workspaces`;
    const workspace = await call(edir, { name: "Integration Edir" }, 201);
    const today = new Date().toISOString().slice(0, 10);
    await call(
      `${edir}/${workspace.workspaceId}/rules`,
      { effectiveDate: today },
      201,
    );
    const membership = await call(
      `${edir}/${workspace.workspaceId}/memberships`,
      { personId: person.personId, joinDate: today },
      201,
    );
    const family = `${edir}/${workspace.workspaceId}/memberships/${membership.membershipId}/family`;
    await call(
      family,
      {
        relatedPersonId: related.personId,
        relationshipType: "CHILD",
        effectiveFrom: today,
      },
      201,
    );
    await withTenantTransaction(tenant, async (tx) => {
      assert.equal(await tx.equbCycleParticipation.count(), 0);
      assert.equal(
        await tx.edirMembership.count({
          where: { personId: related.personId },
        }),
        0,
      );
    });
    const equb = `/api/equb/tenants/${tenant}/workspaces`;
    const equbWorkspace = await call(equb, { name: "Integration Equb" }, 201);
    const cycle = await call(
      `${equb}/${equbWorkspace.equbWorkspaceId}/cycles`,
      {
        name: "Independent cycle",
        rules: {
          contributionAmount: "100",
          currency: "ETB",
          frequencyCode: "WEEKLY",
          durationPeriods: 10,
          memberCapacity: 3,
          selectionMethod: "ROTATION",
          paymentMethods: ["CASH"],
        },
      },
      201,
    );
    const cyclePath = `${equb}/${equbWorkspace.equbWorkspaceId}/cycles/${cycle.equbCycleId}`;
    await call(`${cyclePath}/ready`, {}, 201);
    // EDIR authority survives withdrawal of the independent EQUB grant.
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
        [roles.EQUB_PARTICIPATION_CREATE],
      );
    });
    await call(
      `${cyclePath}/participants`,
      { personId: person.personId, participationNo: 1 },
      403,
    );
    await call(family);
    await fixture.scope(tenant, async () => {
      await fixture.admin.query(
        "UPDATE platform.role SET status='ACTIVE' WHERE role_id=$1",
        [roles.EQUB_PARTICIPATION_CREATE],
      );
    });
    await call(
      `${cyclePath}/participants`,
      { personId: person.personId, participationNo: 1 },
      201,
    );
    await call(
      `${cyclePath}/participants`,
      { personId: related.personId, participationNo: 2 },
      201,
    );
    await call(`${cyclePath}/activate`, {}, 201);
    await withTenantTransaction(tenant, async (tx) => {
      assert.equal(await tx.platformPerson.count(), 2);
      assert.equal(await tx.edirMembership.count(), 1);
      assert.equal(await tx.edirRelationship.count(), 1);
      assert.equal(await tx.equbCycleParticipation.count(), 2);
      assert.equal(
        await tx.edirMembership.count({
          where: { personId: related.personId },
        }),
        0,
      );
      assert.equal(await tx.platformTenantAccess.count(), 1);
    });
    console.log(
      "[PASS] Dual-product context, one P06 identity reused by independent Membership/Family/Participation, no implicit relationships/accounts, and independent EQUB authorization.",
    );
  } finally {
    await app.close();
    if (tenant)
      await fixture.scope(tenant, async () => {
        for (const table of [
          "audit.audit_event",
          "equb.participation_history",
          "equb.cycle_participation",
          "equb.cycle_rule_snapshot",
          "equb.cycle",
          "equb.workspace",
          "edir.relationship_history",
          "edir.relationship",
          "edir.membership_history",
          "edir.membership",
          "edir.rule_version",
          "edir.workspace",
          "platform.person",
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
