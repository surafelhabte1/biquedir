-- Permanent vocabulary only: no role or user grants.
BEGIN;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('EDIR_WORKSPACE_ACCESS', 'Enter an entitled EDIR tenant context; grants no operational permissions.'),
    ('EQUB_WORKSPACE_ACCESS', 'Enter an entitled EQUB tenant context; grants no operational permissions.'),
    ('PLATFORM_ACCESS', 'Enter the platform context through effective global authority; grants no tenant authority.')
  ) AS definitions(code, description)
  LOOP
    IF EXISTS (SELECT 1 FROM platform.permission WHERE permission_code=item.code AND description IS DISTINCT FROM item.description) THEN
      RAISE EXCEPTION 'Permission definition collision: %', item.code;
    END IF;
    INSERT INTO platform.permission(permission_code,description)
    VALUES(item.code,item.description) ON CONFLICT(permission_code) DO NOTHING;
  END LOOP;
END $$;

-- Ownership/global scope only. Effectiveness and permissions are application rules.
CREATE POLICY platform_user_global_assignment_discovery ON platform.role_assignment
FOR SELECT TO biquedir_app
USING (app.current_tenant_id() IS NULL
  AND tenant_id IS NULL AND tenant_access_id IS NULL
  AND user_id=app.current_platform_user_id());

-- One-way dependency on assignments avoids recursive policies.
CREATE POLICY platform_user_global_role_discovery ON platform.role
FOR SELECT TO biquedir_app
USING (app.current_tenant_id() IS NULL AND tenant_id IS NULL AND owner_scope='PLATFORM'
  AND EXISTS (SELECT 1 FROM platform.role_assignment assignment
    WHERE assignment.role_id=role.role_id
      AND assignment.user_id=app.current_platform_user_id()
      AND assignment.tenant_id IS NULL AND assignment.tenant_access_id IS NULL));
COMMIT;
