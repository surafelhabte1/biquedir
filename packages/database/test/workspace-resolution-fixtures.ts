import { Client } from "pg";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

/** Administrative fixture connection only; never used by the resolver. */
export async function createWorkspaceFixtures() {
  const admin = new Client({ connectionString: process.env.DIRECT_URL });
  await admin.connect();
  const users: string[] = [], tenants: string[] = [], roles: string[] = [];
  async function user(authUserId: string) {
    const id = randomUUID(); users.push(id);
    await admin.query("INSERT INTO platform.user_account(user_id,auth_user_id,login_identifier) VALUES($1,$2,$3)",[id,authUserId,`p02b1-${id}`]);
    return id;
  }
  async function tenant(product: "EDIR" | "EQUB" = "EDIR") {
    const id = randomUUID(); tenants.push(id);
    await admin.query("INSERT INTO platform.tenant(tenant_id,tenant_code,tenant_type,edir_workspace_capacity,name,lifecycle_status) VALUES($1,$2,$3,$4,$5,'ACTIVE')",[id,`p02b1-${id}`,product,product === "EDIR" ? 1 : null,`Private tenant ${id}`]);
    return id;
  }
  async function scope(id: string, work: ()=>Promise<void>) {
    await admin.query("BEGIN");
    try { await admin.query("SELECT set_config('app.tenant_id',$1,true)",[id]); await work(); await admin.query("COMMIT"); }
    catch(error) { await admin.query("ROLLBACK"); throw error; }
  }
  async function access(userId: string, tenantId: string) {
    const id=randomUUID();
    await scope(tenantId,async()=>{await admin.query("INSERT INTO platform.tenant_access(tenant_access_id,user_id,tenant_id,effective_from) VALUES($1,$2,$3,now()-interval '1 hour')",[id,userId,tenantId]);});
    return id;
  }
  async function entitlement(tenantId: string, product: string) {
    const tenantType = (await admin.query("SELECT tenant_type FROM platform.tenant WHERE tenant_id=$1",[tenantId])).rows[0]?.tenant_type;
    assert.equal(tenantType, product, "Fixture product must match its tenant type.");
  }
  async function grant(userId: string, permission: string, tenantId: string|null=null, accessId: string|null=null) {
    const role=randomUUID(), assignment=randomUUID(); roles.push(role);
    const domain=permission.startsWith("EDIR")?"EDIR":permission.startsWith("EQUB")?"EQUB":"PLATFORM";
    const work=async()=>{
      await admin.query("INSERT INTO platform.role(role_id,owner_scope,tenant_id,role_code,name,domain_scope) VALUES($1,$2,$3,$4,'P02-B1 test role',$5)",[role,tenantId?"TENANT":"PLATFORM",tenantId,`p02b1-${role}`,domain]);
      await admin.query("INSERT INTO platform.role_permission(role_id,permission_id) SELECT $1,permission_id FROM platform.permission WHERE permission_code=$2",[role,permission]);
      await admin.query("INSERT INTO platform.role_assignment(role_assignment_id,user_id,role_id,tenant_id,tenant_access_id,domain_scope,effective_from) VALUES($1,$2,$3,$4,$5,$6,now()-interval '1 hour')",[assignment,userId,role,tenantId,accessId,domain]);
    };
    if(tenantId) await scope(tenantId,work); else await work();
    return {role,assignment};
  }
  async function chairperson(userId: string, tenantId: string, accessId: string) {
    const assignment=randomUUID();
    let role = "";
    await scope(tenantId,async()=>{
      const existing = await admin.query("SELECT role_id FROM platform.role WHERE tenant_id=$1 AND role_code='CHAIRPERSON' AND status='ACTIVE' LIMIT 1",[tenantId]);
      role = existing.rows[0]?.role_id ?? randomUUID();
      if (!existing.rows[0]) {
        roles.push(role);
        await admin.query("INSERT INTO platform.role(role_id,owner_scope,tenant_id,role_code,name,domain_scope) VALUES($1,'TENANT',$2,'CHAIRPERSON','P02-B1 test chairperson','EDIR')",[role,tenantId]);
      }
      await admin.query("INSERT INTO platform.role_assignment(role_assignment_id,user_id,role_id,tenant_id,tenant_access_id,domain_scope,effective_from) VALUES($1,$2,$3,$4,$5,'EDIR',now()-interval '1 hour')",[assignment,userId,role,tenantId,accessId]);
    });
    return {role,assignment};
  }
  async function cleanup(authIds: string[]) {
    // Administrative fixture cleanup, never performed by application runtime.
    await admin.query("BEGIN");
    try {
      for(const id of tenants) {
        await admin.query("SELECT set_config('app.tenant_id',$1,true)",[id]);
        await admin.query("DELETE FROM platform.role_assignment WHERE tenant_id=$1",[id]);
        await admin.query("DELETE FROM platform.role_permission WHERE role_id IN (SELECT role_id FROM platform.role WHERE tenant_id=$1)",[id]);
        await admin.query("DELETE FROM platform.role WHERE tenant_id=$1",[id]);
        await admin.query("DELETE FROM platform.tenant_access WHERE tenant_id=$1",[id]);
      }
      await admin.query("SELECT set_config('app.tenant_id','',true)");
      await admin.query("DELETE FROM platform.role_assignment WHERE user_id=ANY($1::uuid[])",[users]);
      await admin.query("DELETE FROM platform.role_permission WHERE role_id=ANY($1::uuid[])",[roles]);
      await admin.query("DELETE FROM platform.role WHERE role_id=ANY($1::uuid[])",[roles]);
      await admin.query("DELETE FROM platform.user_account WHERE user_id=ANY($1::uuid[])",[users]);
      await admin.query("DELETE FROM platform.tenant WHERE tenant_id=ANY($1::uuid[])",[tenants]);
      await admin.query('DELETE FROM auth.session WHERE user_id=ANY($1::uuid[])',[authIds]);
      await admin.query('DELETE FROM auth.account WHERE user_id=ANY($1::uuid[])',[authIds]);
      await admin.query('DELETE FROM auth."user" WHERE id=ANY($1::uuid[])',[authIds]);
      await admin.query("COMMIT");
      const residue=await admin.query('SELECT (SELECT count(*) FROM platform.user_account WHERE user_id=ANY($1::uuid[])) + (SELECT count(*) FROM platform.tenant WHERE tenant_id=ANY($2::uuid[])) + (SELECT count(*) FROM auth."user" WHERE id=ANY($3::uuid[])) AS n',[users,tenants,authIds]);
      assert.equal(Number(residue.rows[0].n),0,"Workspace fixtures must leave no identities or tenants.");
    } catch(error) { await admin.query("ROLLBACK"); throw error; }
    finally { await admin.end(); }
  }
  return {admin,user,tenant,scope,access,entitlement,grant,chairperson,cleanup};
}
