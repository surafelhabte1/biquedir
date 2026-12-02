-- Registration created the EDIR secretary's membership and officer role catalog,
-- but omitted the role assignment required by workspace authorization. Restore
-- that assignment for existing officer memberships; keep it workspace-scoped.
INSERT INTO platform.role (
  owner_scope, tenant_id, role_code, name, domain_scope, status
)
SELECT 'TENANT', tenant.tenant_id, officer.role_code,
       initcap(lower(officer.role_code)), 'EDIR', 'ACTIVE'
  FROM platform.tenant tenant
  JOIN (VALUES ('SECRETARY'), ('COLLECTOR'), ('CHAIRPERSON')) AS officer(role_code)
    ON true
 WHERE tenant.tenant_type = 'EDIR'
   AND EXISTS (
     SELECT 1
       FROM edir.membership membership
      WHERE membership.tenant_id = tenant.tenant_id
        AND membership.member_role = officer.role_code
   )
ON CONFLICT (tenant_id, role_code) WHERE tenant_id IS NOT NULL DO NOTHING;

UPDATE platform.role role
   SET status = 'ACTIVE', domain_scope = 'EDIR'
  FROM platform.tenant tenant
 WHERE role.tenant_id = tenant.tenant_id
   AND tenant.tenant_type = 'EDIR'
   AND role.role_code IN ('SECRETARY', 'COLLECTOR', 'CHAIRPERSON');

INSERT INTO platform.role_permission (role_id, permission_id)
SELECT role.role_id, permission.permission_id
  FROM platform.role role
  JOIN platform.tenant tenant ON tenant.tenant_id = role.tenant_id
  JOIN platform.permission permission
    ON permission.permission_code = ANY(ARRAY[
      'EDIR_WORKSPACE_ACCESS', 'EDIR_WORKSPACE_READ',
      'EDIR_MEMBERSHIP_READ', 'EDIR_FAMILY_READ', 'EDIR_BYLAW_READ',
      'EDIR_WORKSPACE_CREATE', 'EDIR_RULES_CONFIGURE', 'EDIR_MEMBERSHIP_CREATE',
      'EDIR_MEMBERSHIP_UPDATE', 'EDIR_FAMILY_MANAGE', 'EDIR_BYLAW_MANAGE',
      'EDIR_CONTRIBUTION_READ', 'EDIR_CONTRIBUTION_CONFIGURE', 'EDIR_CONTRIBUTION_RECORD',
      'EDIR_MEETING_READ', 'EDIR_MEETING_MANAGE', 'EDIR_GOVERNANCE_READ',
      'EDIR_GOVERNANCE_MANAGE', 'PERSON_READ', 'PERSON_CREATE',
      'TENANT_SETTINGS_READ', 'TENANT_SETTINGS_UPDATE'
    ]::text[])
 WHERE tenant.tenant_type = 'EDIR'
   AND role.role_code IN ('SECRETARY', 'COLLECTOR', 'CHAIRPERSON')
   AND role.status = 'ACTIVE'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO platform.role_assignment (
  user_id, role_id, tenant_access_id, tenant_id, domain_scope,
  resource_type, resource_id, assigned_by_user_id
)
SELECT membership.user_id,
       role.role_id,
       access.tenant_access_id,
       membership.tenant_id,
       'EDIR',
       'EDIR_WORKSPACE',
       membership.edir_workspace_id,
       NULL
  FROM edir.membership membership
  JOIN edir.workspace workspace
    ON workspace.tenant_id = membership.tenant_id
   AND workspace.edir_workspace_id = membership.edir_workspace_id
  JOIN platform.tenant tenant
    ON tenant.tenant_id = membership.tenant_id
   AND tenant.tenant_type = 'EDIR'
   AND tenant.lifecycle_status = 'ACTIVE'
  JOIN platform.tenant_access access
    ON access.tenant_id = membership.tenant_id
   AND access.user_id = membership.user_id
   AND access.access_status = 'ACTIVE'
   AND access.effective_from <= now()
   AND (access.effective_to IS NULL OR access.effective_to > now())
  JOIN platform.role role
    ON role.tenant_id = membership.tenant_id
   AND role.role_code = membership.member_role
   AND role.domain_scope = 'EDIR'
   AND role.status = 'ACTIVE'
 WHERE membership.member_role IN ('SECRETARY', 'COLLECTOR', 'CHAIRPERSON')
   AND membership.current_status = 'ACTIVE'
   AND workspace.status = 'ACTIVE'
   AND NOT EXISTS (
     SELECT 1
       FROM platform.role_assignment assignment
      WHERE assignment.tenant_id = membership.tenant_id
        AND assignment.user_id = membership.user_id
        AND assignment.tenant_access_id = access.tenant_access_id
        AND assignment.role_id = role.role_id
        AND assignment.domain_scope = 'EDIR'
        AND assignment.resource_type = 'EDIR_WORKSPACE'
        AND assignment.resource_id = membership.edir_workspace_id
        AND assignment.effective_from <= now()
        AND (assignment.effective_to IS NULL OR assignment.effective_to > now())
   );
