import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { auth } from "@biquedir/auth";
import { AppModule } from "../../src/app.module.js";
import { createWorkspaceFixtures } from "../../../../packages/database/test/workspace-resolution-fixtures.ts";
import {
  prisma,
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
    const base = `${await app.getUrl()}/api/platform/context`;
    async function identity() {
      const email = `p02b15-${randomUUID()}@example.test`,
        password = `P02B15-${randomUUID()}!`;
      const created = await auth.api.signUpEmail({
        body: { name: "Selected context test", email, password },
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
      b = await identity(),
      p = await identity();
    async function request(path: string, cookie = a.cookie, status = 403) {
      const response = await fetch(base + path, {
        headers: { cookie, "x-user-id": b.id },
      });
      assert.equal(response.status, status, `Expected ${status} for ${path}`);
      if (status === 200)
        assert.equal(response.headers.get("cache-control"), "no-store");
      return response.json();
    }
    assert.equal((await fetch(base + "/platform")).status, 401);
    assert.equal(
      (await fetch(base + `/tenant/${randomUUID()}/EDIR`)).status,
      401,
    );
    await request("/platform"); // missing bridge
    const ua = await fixture.user(a.id),
      ub = await fixture.user(b.id),
      up = await fixture.user(p.id);
    const ta = await fixture.tenant(),
      tb = await fixture.tenant();
    const aa = await fixture.access(ua, ta),
      ab = await fixture.access(ub, tb);
    await fixture.entitlement(ta, "EDIR");
    await fixture.entitlement(tb, "EQUB");
    const edirPath = `/tenant/${ta}/EDIR`,
      equbPath = `/tenant/${ta}/EQUB`;
    await request(edirPath); // entitlement alone
    const edir = await fixture.grant(ua, "EDIR_WORKSPACE_ACCESS", ta, aa);
    await fixture.grant(ub, "EQUB_WORKSPACE_ACCESS", tb, ab);
    const expected = {
      tenantId: ta,
      tenantName: `Private tenant ${ta}`,
      product: "EDIR",
    };
    assert.deepEqual(await request(edirPath, a.cookie, 200), expected);
    assert.deepEqual(await request(`/tenant/${tb}/EQUB`, b.cookie, 200), {
      tenantId: tb,
      tenantName: `Private tenant ${tb}`,
      product: "EQUB",
    });
    const denial = await request(
      `/tenant/${tb}/EQUB?authUserId=${b.id}&platformUserId=${ub}&tenantAccessId=${ab}&permissionCode=EQUB_WORKSPACE_ACCESS&role=admin&domainScope=EQUB`,
    );
    assert.deepEqual(await request(`/tenant/${randomUUID()}/EQUB`), denial);
    assert.deepEqual(await request("/tenant/not-a-uuid/EDIR"), denial);
    await request(equbPath); // unauthorized product
    await fixture.grant(ua, "EQUB_WORKSPACE_ACCESS", ta, aa);
    await request(equbPath); // permission without entitlement
    await fixture.entitlement(ta, "EQUB");
    assert.deepEqual(await request(equbPath, a.cookie, 200), {
      ...expected,
      product: "EQUB",
    });
    await request(`/tenant/${ta}/edir`, a.cookie, 400);
    await request(`/tenant/${ta}/FINANCE`, a.cookie, 400);
    await request("/platform"); // tenant authority is not platform authority
    const global = await fixture.grant(up, "PLATFORM_ACCESS");
    assert.deepEqual(await request("/platform", p.cookie, 200), {
      context: "PLATFORM",
    });
    await request(edirPath, p.cookie); // platform authority is not tenant authority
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
      await request(edirPath);
      await change(
        "UPDATE platform.tenant_access SET access_status='ACTIVE',effective_from=now()-interval '1 hour',effective_to=NULL WHERE tenant_access_id=$1",
        [aa],
      );
    }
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
      await request(edirPath);
    }
    await fixture.admin.query(
      "UPDATE platform.tenant SET lifecycle_status='ACTIVE' WHERE tenant_id=$1",
      [ta],
    );
    for (const sql of [
      "UPDATE platform.tenant_product_access SET enabled=false WHERE tenant_id=$1",
      "UPDATE platform.tenant_product_access SET effective_from=now()-interval '2 days',effective_to=now()-interval '1 day' WHERE tenant_id=$1",
      "UPDATE platform.tenant_product_access SET effective_from=now()+interval '1 day' WHERE tenant_id=$1",
    ]) {
      await change(sql, [ta]);
      await request(edirPath);
      await change(
        "UPDATE platform.tenant_product_access SET enabled=true,effective_from=now()-interval '1 hour',effective_to=NULL WHERE tenant_id=$1",
        [ta],
      );
    }
    assert.deepEqual(await request(edirPath, a.cookie, 200), expected);
    await change(
      "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
      [edir.role],
    );
    await request(edirPath); // later requests must reauthorize
    await change("UPDATE platform.role SET status='ACTIVE' WHERE role_id=$1", [
      edir.role,
    ]);
    for (const sql of [
      "UPDATE platform.role SET status='INACTIVE' WHERE role_id=$1",
      "UPDATE platform.role_assignment SET effective_from=now()+interval '1 day' WHERE role_id=$1",
      "UPDATE platform.role_assignment SET effective_from=now()-interval '2 days',effective_to=now()-interval '1 day' WHERE role_id=$1",
      "UPDATE platform.role_assignment SET domain_scope='EDIR' WHERE role_id=$1",
    ]) {
      await fixture.admin.query(sql, [global.role]);
      await request("/platform", p.cookie);
      await fixture.admin.query(
        "UPDATE platform.role SET status='ACTIVE' WHERE role_id=$1",
        [global.role],
      );
      await fixture.admin.query(
        "UPDATE platform.role_assignment SET effective_from=now()-interval '1 hour',effective_to=NULL,domain_scope='PLATFORM' WHERE role_id=$1",
        [global.role],
      );
    }
    await fixture.admin.query(
      "DELETE FROM platform.role_permission WHERE role_id=$1",
      [global.role],
    );
    await request("/platform", p.cookie); // role alone conveys no authority
    for (const [user, cookie, path] of [
      [ua, a.cookie, edirPath],
      [up, p.cookie, "/platform"],
    ]) {
      await fixture.admin.query(
        "UPDATE platform.user_account SET account_status='INACTIVE' WHERE user_id=$1",
        [user],
      );
      await request(path!, cookie!);
      await fixture.admin.query(
        "UPDATE platform.user_account SET account_status='ACTIVE' WHERE user_id=$1",
        [user],
      );
    }
    const original = prisma.platformUserAccount.findUnique;
    try {
      prisma.platformUserAccount.findUnique = (() => {
        throw new Error("Controlled service outage");
      }) as typeof original;
      await request(edirPath, a.cookie, 500);
      await request("/platform", p.cookie, 500);
    } finally {
      prisma.platformUserAccount.findUnique = original;
    }
    console.log(
      "[PASS] Selected tenant/product and platform HTTP authorization, minimal metadata, non-disclosure, no-store, reauthorization and service failure distinction.",
    );
  } finally {
    await app.close();
    await fixture.cleanup(ids);
    await disconnectDatabase();
  }
  console.log("BIQUEDIR SELECTED CONTEXT VERIFICATION PASS (fixtures cleaned)");
}
main().catch((error) => {
  console.error(
    error instanceof assert.AssertionError
      ? error.message
      : "Selected context verification failed (credential details suppressed).",
  );
  process.exitCode = 1;
});
