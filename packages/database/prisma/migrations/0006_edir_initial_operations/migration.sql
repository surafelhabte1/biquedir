BEGIN;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('EDIR_WORKSPACE_READ', 'Read EDIR workspaces and effective registration configuration; grants no mutation authority.'),
    ('EDIR_WORKSPACE_CREATE', 'Establish an EDIR workspace in SETUP; grants no configuration or membership authority.'),
    ('EDIR_RULES_CONFIGURE', 'Establish effective initial EDIR registration rules and activate a SETUP workspace.'),
    ('EDIR_MEMBERSHIP_READ', 'Read bounded EDIR membership records within authorized workspace scope.'),
    ('EDIR_MEMBERSHIP_CREATE', 'Register a tenant Person in an operational EDIR workspace under effective rules.')
  ) AS definitions(code, description)
  LOOP
    IF EXISTS (SELECT 1 FROM platform.permission WHERE permission_code=item.code AND description IS DISTINCT FROM item.description) THEN
      RAISE EXCEPTION 'Permission definition collision: %', item.code;
    END IF;
    INSERT INTO platform.permission(permission_code,description) VALUES(item.code,item.description) ON CONFLICT(permission_code) DO NOTHING;
  END LOOP;
END $$;
COMMIT;
