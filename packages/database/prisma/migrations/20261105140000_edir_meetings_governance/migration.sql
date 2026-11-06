BEGIN;

ALTER TABLE edir.meeting
  ADD COLUMN title text NOT NULL DEFAULT 'EDIR meeting',
  ADD COLUMN meeting_type text NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN location text,
  ADD COLUMN agenda text;

DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('EDIR_MEETING_READ', 'Read scheduled EDIR meetings and attendance within an authorized workspace.'),
    ('EDIR_MEETING_MANAGE', 'Schedule EDIR meetings, record attendance, and queue member notifications.'),
    ('EDIR_GOVERNANCE_READ', 'Read EDIR decisions, committees, and office holders within an authorized workspace.'),
    ('EDIR_GOVERNANCE_MANAGE', 'Record EDIR decisions, committees, and office holder assignments within an authorized workspace.')
  ) AS definitions(code, description)
  LOOP
    IF EXISTS (SELECT 1 FROM platform.permission WHERE permission_code=item.code AND description IS DISTINCT FROM item.description) THEN
      RAISE EXCEPTION 'Permission definition collision: %', item.code;
    END IF;
    INSERT INTO platform.permission(permission_code, description)
      VALUES (item.code, item.description)
      ON CONFLICT (permission_code) DO NOTHING;
  END LOOP;

  INSERT INTO platform.role_permission(role_id, permission_id)
  SELECT role.role_id, permission.permission_id
  FROM platform.role
  JOIN platform.tenant ON tenant.tenant_id = role.tenant_id AND tenant.tenant_type = 'EDIR'
  CROSS JOIN platform.permission
  WHERE role.role_code IN ('TENANT_ADMIN', 'CHAIRPERSON')
    AND permission.permission_code IN ('EDIR_MEETING_READ', 'EDIR_MEETING_MANAGE', 'EDIR_GOVERNANCE_READ', 'EDIR_GOVERNANCE_MANAGE')
  ON CONFLICT DO NOTHING;
END $$;

COMMIT;
