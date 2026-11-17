-- Members moved from an EDIR officer role need the ordinary member role
-- assignment to keep workspace access after their officer assignment ends.
INSERT INTO platform.role (owner_scope, tenant_id, role_code, name, domain_scope, status)
SELECT 'TENANT', member.tenant_id, 'EDIR_MEMBER', 'EDIR Member', 'EDIR', 'ACTIVE'
  FROM (SELECT DISTINCT tenant_id FROM edir.membership WHERE member_role = 'MEMBER') member
 WHERE NOT EXISTS (
   SELECT 1 FROM platform.role role
    WHERE role.tenant_id = member.tenant_id AND role.role_code = 'EDIR_MEMBER'
 );

INSERT INTO platform.role_permission (role_id, permission_id)
SELECT role.role_id, permission.permission_id
  FROM platform.role role
  JOIN platform.permission permission
    ON permission.permission_code IN ('EDIR_WORKSPACE_ACCESS', 'EDIR_WORKSPACE_READ')
 WHERE role.role_code = 'EDIR_MEMBER'
   AND role.domain_scope = 'EDIR'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO platform.role_assignment (
  user_id, role_id, tenant_access_id, tenant_id, domain_scope,
  resource_type, resource_id, assigned_by_user_id
)
SELECT membership.user_id, role.role_id, access.tenant_access_id,
       membership.tenant_id, 'EDIR', 'EDIR_WORKSPACE', membership.edir_workspace_id,
       membership.user_id
  FROM edir.membership membership
  JOIN edir.workspace workspace
    ON workspace.tenant_id = membership.tenant_id
   AND workspace.edir_workspace_id = membership.edir_workspace_id
  JOIN platform.tenant_access access
    ON access.tenant_id = membership.tenant_id
   AND access.user_id = membership.user_id
   AND access.access_status = 'ACTIVE'
  JOIN platform.role role
    ON role.tenant_id = membership.tenant_id
   AND role.role_code = 'EDIR_MEMBER'
   AND role.domain_scope = 'EDIR'
   AND role.status = 'ACTIVE'
 WHERE membership.member_role = 'MEMBER'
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
