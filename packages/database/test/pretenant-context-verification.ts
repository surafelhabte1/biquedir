import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { prisma, disconnectDatabase, withPlatformUserDiscoveryTransaction, withTenantTransaction } from "../src/index.ts";

const admin = new Client({ connectionString: process.env.DIRECT_URL });
const runtime = new Client({ connectionString: process.env.DATABASE_URL });
const a = randomUUID(), b = randomUUID(), tenantA = randomUUID(), tenantB = randomUUID();
const accessA = randomUUID(), accessB = randomUUID(), inactiveAccess = randomUUID();
async function count(table: string): Promise<number> {
  return Number((await runtime.query(`SELECT count(*) AS n FROM ${table}`)).rows[0].n);
}
async function denied(sql: string, values: string[], code: string) {
  await runtime.query("SAVEPOINT mutation_check");
  try {
    await assert.rejects(runtime.query(sql, values), (error: unknown) => (error as { code?: string }).code === code);
  } finally { await runtime.query("ROLLBACK TO SAVEPOINT mutation_check"); }
}
async function main() {
  assert(process.env.DIRECT_URL && process.env.DATABASE_URL, "Verification database environment required.");
  await admin.connect();
  await runtime.connect();
  try {
    const role = (await runtime.query("SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname=current_user")).rows[0];
    assert.equal(role.current_user, "biquedir_app");
    assert.equal(role.rolsuper, false); assert.equal(role.rolbypassrls, false);
    const rls = (await runtime.query("SELECT relrowsecurity,relforcerowsecurity FROM pg_class WHERE oid='platform.tenant_access'::regclass")).rows[0];
    assert(rls.relrowsecurity && rls.relforcerowsecurity);

    await admin.query("BEGIN");
    try {
      await admin.query("INSERT INTO platform.tenant(tenant_id,tenant_code,name) VALUES($1::uuid,$1::text,'P02-A A'),($2::uuid,$2::text,'P02-A B')", [tenantA, tenantB]);
      await admin.query("INSERT INTO platform.user_account(user_id,login_identifier) VALUES($1::uuid,$1::text),($2::uuid,$2::text)", [a,b]);
      for (const [tenant,user,access] of [[tenantA,a,accessA],[tenantB,b,accessB]]) {
        await admin.query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
        await admin.query("INSERT INTO platform.tenant_access(tenant_access_id,user_id,tenant_id) VALUES($1,$2,$3)", [access,user,tenant]);
        await admin.query("INSERT INTO platform.person(tenant_id,given_name) VALUES($1,'P02-A proof')", [tenant]);
        await admin.query("INSERT INTO platform.tenant_product_access(tenant_id,product_code) VALUES($1,'EDIR')", [tenant]);
      }
      await admin.query("SELECT set_config('app.tenant_id',$1,true)", [tenantA]);
      await admin.query("INSERT INTO platform.tenant_access(tenant_access_id,user_id,tenant_id,access_status,effective_from,effective_to) VALUES($1,$2,$3,'REVOKED',now()-interval '2 days',now()-interval '1 day')", [inactiveAccess,a,tenantA]);
      await admin.query("COMMIT");
    } catch (error) { await admin.query("ROLLBACK"); throw error; }

    for (const [user,expected] of [[a,[accessA,inactiveAccess]],[b,[accessB]]] as const) {
      await withPlatformUserDiscoveryTransaction(user, async tx => {
        const rows = await tx.platformTenantAccess.findMany({select:{tenantAccessId:true}});
        assert.deepEqual(rows.map(row=>row.tenantAccessId).sort(), [...expected].sort());
        assert.equal(await tx.platformPerson.count(),0);
        assert.equal(await tx.platformTenantProductAccess.count(),0);
        await assert.rejects(tx.$executeRaw`INSERT INTO platform.tenant(tenant_code,name) VALUES ('p02a-readonly','denied')`);
      });
    }
    console.log("[PASS] A/B ownership isolation; ineligible owned rows remain visible; helper is read-only; business/product rows remain hidden.");
    await assert.rejects(withPlatformUserDiscoveryTransaction("malformed", async()=>null), /valid UUID/);
    await assert.rejects(withPlatformUserDiscoveryTransaction(a,async()=>{throw new Error("rollback proof");}), /rollback proof/);
    assert.equal(await prisma.platformTenantAccess.count(),0);
    await withTenantTransaction(tenantA,async tx=>assert.equal(await tx.platformPerson.count(),1));
    console.log("[PASS] UUID validation and existing tenant transaction behavior.");

    // Dedicated restricted connection proves physical connection reuse, without
    // relying on a pool choosing the same backend by chance.
    const pid = (await runtime.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    assert.equal(await count("platform.tenant_access"),0);
    for (const context of ["", "malformed", "123", a, b]) {
      await runtime.query("BEGIN");
      await runtime.query("SELECT set_config('app.platform_user_id',$1,true)",[context]);
      assert.equal(await count("platform.tenant_access"), context===a?2:context===b?1:0);
      assert.equal(await count("platform.person"),0);
      assert.equal(await count("platform.tenant_product_access"),0);
      if(context===a) {
        await denied("INSERT INTO platform.tenant_access(user_id,tenant_id) VALUES($1,$2)",[a,tenantB],"42501");
        assert.equal((await runtime.query("UPDATE platform.tenant_access SET access_status='REVOKED' WHERE tenant_access_id=$1",[accessA])).rowCount,0);
        assert.equal((await runtime.query("DELETE FROM platform.tenant_access WHERE tenant_access_id=$1",[accessA])).rowCount,0);
        await denied("INSERT INTO platform.person(tenant_id,given_name) VALUES($1,'denied')",[tenantA],"42501");
      }
      await runtime.query("COMMIT");
      assert.equal(await count("platform.tenant_access"),0);
    }
    await runtime.query("BEGIN");
    await runtime.query("SELECT set_config('app.platform_user_id',$1,true)",[a]);
    assert.equal(await count("platform.tenant_access"),2);
    await runtime.query("ROLLBACK");
    assert.equal(await count("platform.tenant_access"),0);
    assert.equal((await runtime.query("SELECT pg_backend_pid() AS pid")).rows[0].pid,pid);
    await runtime.query("BEGIN");
    await runtime.query("SELECT set_config('app.platform_user_id',$1,true),set_config('app.tenant_id',$2,true)",[a,tenantB]);
    const tenantRows = (await runtime.query("SELECT tenant_access_id FROM platform.tenant_access")).rows;
    assert.deepEqual(tenantRows.map(row=>row.tenant_access_id),[accessB]);
    await runtime.query("ROLLBACK");
    assert.equal(await count("platform.tenant_access"),0);
    console.log("[PASS] Missing/malformed context fails closed; mutation policies unchanged; commit/rollback and same-connection reuse do not leak identity.");
  } finally {
    await admin.query("BEGIN");
    try {
      for(const tenant of [tenantA,tenantB]) {
        await admin.query("SELECT set_config('app.tenant_id',$1,true)",[tenant]);
        await admin.query("DELETE FROM platform.tenant_access WHERE tenant_id=$1",[tenant]);
        await admin.query("DELETE FROM platform.person WHERE tenant_id=$1",[tenant]);
        await admin.query("DELETE FROM platform.tenant_product_access WHERE tenant_id=$1",[tenant]);
      }
      await admin.query("DELETE FROM platform.user_account WHERE user_id IN ($1,$2)",[a,b]);
      await admin.query("DELETE FROM platform.tenant WHERE tenant_id IN ($1,$2)",[tenantA,tenantB]);
      await admin.query("COMMIT");
      assert.equal(Number((await admin.query("SELECT count(*) AS n FROM platform.tenant WHERE tenant_id IN ($1,$2)",[tenantA,tenantB])).rows[0].n),0);
    } catch(error) { await admin.query("ROLLBACK"); throw error; }
    finally { await Promise.all([admin.end(),runtime.end(),disconnectDatabase()]); }
  }
  console.log("BIQUEDIR PRE-TENANT CONTEXT VERIFICATION PASS (fixtures cleaned)");
}
main().catch(()=>{ console.error("Pre-tenant security verification failed; no credential values logged."); process.exitCode=1; });
