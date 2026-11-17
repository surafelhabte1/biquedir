BEGIN;

-- Existing approved tenants already have officer assignments, but earlier
-- provisioning created the roles without their permission links. Backfill the
-- same permission set used for credential setup so their workspaces resolve.
INSERT INTO platform.role_permission (role_id, permission_id)
SELECT DISTINCT role.role_id, permission.permission_id
FROM platform.role AS role
JOIN platform.tenant AS tenant
  ON tenant.tenant_id = role.tenant_id
JOIN platform.permission AS permission
  ON permission.permission_code = ANY(
    CASE tenant.tenant_type
      WHEN 'EQUB' THEN ARRAY[
        'EQUB_WORKSPACE_ACCESS', 'EQUB_WORKSPACE_READ', 'EQUB_TEMPLATE_READ',
        'EQUB_CYCLE_READ', 'EQUB_PARTICIPATION_READ', 'EQUB_SAVING_READ',
        'EQUB_WORKSPACE_CREATE', 'EQUB_TEMPLATE_CREATE', 'EQUB_CYCLE_CREATE',
        'EQUB_CYCLE_CONFIGURE', 'EQUB_PARTICIPATION_CREATE', 'EQUB_CYCLE_ACTIVATE',
        'EQUB_SAVING_RECORD', 'PERSON_READ', 'PERSON_CREATE',
        'TENANT_SETTINGS_READ', 'TENANT_SETTINGS_UPDATE'
      ]::text[]
      WHEN 'EDIR' THEN ARRAY[
        'EDIR_WORKSPACE_ACCESS', 'EDIR_WORKSPACE_READ', 'EDIR_MEMBERSHIP_READ',
        'EDIR_FAMILY_READ', 'EDIR_BYLAW_READ', 'EDIR_WORKSPACE_CREATE',
        'EDIR_RULES_CONFIGURE', 'EDIR_MEMBERSHIP_CREATE', 'EDIR_MEMBERSHIP_UPDATE',
        'EDIR_FAMILY_MANAGE', 'EDIR_BYLAW_MANAGE', 'EDIR_CONTRIBUTION_READ',
        'EDIR_CONTRIBUTION_CONFIGURE', 'EDIR_CONTRIBUTION_RECORD', 'EDIR_MEETING_READ',
        'EDIR_MEETING_MANAGE', 'EDIR_GOVERNANCE_READ', 'EDIR_GOVERNANCE_MANAGE',
        'PERSON_READ', 'PERSON_CREATE', 'TENANT_SETTINGS_READ', 'TENANT_SETTINGS_UPDATE'
      ]::text[]
    END
  )
WHERE tenant.tenant_type IN ('EDIR', 'EQUB')
  AND role.owner_scope = 'TENANT'
  AND role.status = 'ACTIVE'
  AND role.role_code IN ('CHAIRPERSON', 'SECRETARY', 'COLLECTOR')
ON CONFLICT DO NOTHING;

COMMIT;
