BEGIN;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('TENANT_SETTINGS_READ', 'Read permitted settings for an authorized tenant.'),
    ('TENANT_SETTINGS_UPDATE', 'Update permitted settings for an authorized tenant.')
  ) AS definitions(code, description)
  LOOP
    IF EXISTS (SELECT 1 FROM platform.permission WHERE permission_code=item.code AND description IS DISTINCT FROM item.description) THEN
      RAISE EXCEPTION 'Permission definition collision: %', item.code;
    END IF;
    INSERT INTO platform.permission(permission_code,description)
    VALUES(item.code,item.description) ON CONFLICT(permission_code) DO NOTHING;
  END LOOP;
END $$;
COMMIT;
