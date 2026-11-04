BEGIN;

DO $$
DECLARE
  v_permission_code text := 'EDIR_MEMBERSHIP_UPDATE';
  v_permission_description text := 'Update member identity and contact details within an authorized EDIR workspace.';
BEGIN
  IF EXISTS (
    SELECT 1 FROM platform.permission AS p
    WHERE p.permission_code = v_permission_code
      AND p.description IS DISTINCT FROM v_permission_description
  ) THEN
    RAISE EXCEPTION 'Permission definition collision: %', v_permission_code;
  END IF;
  INSERT INTO platform.permission (permission_code, description)
  VALUES (v_permission_code, v_permission_description)
  ON CONFLICT (permission_code) DO NOTHING;
END $$;

-- Existing EDIR tenant administrators receive the new EDIR-only capability.
SET LOCAL row_security = off;
INSERT INTO platform.role_permission (role_id, permission_id)
SELECT r.role_id, permission.permission_id
FROM platform.role AS r
JOIN platform.tenant AS tenant ON tenant.tenant_id = r.tenant_id
JOIN platform.permission AS permission ON permission.permission_code = 'EDIR_MEMBERSHIP_UPDATE'
WHERE tenant.tenant_type = 'EDIR'
  AND r.owner_scope = 'TENANT'
  AND r.role_code = 'TENANT_ADMIN'
  AND r.status = 'ACTIVE'
ON CONFLICT (role_id, permission_id) DO NOTHING;

COMMIT;
