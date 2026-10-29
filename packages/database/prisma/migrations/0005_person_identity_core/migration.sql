BEGIN;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('PERSON_READ', 'Read and look up tenant-scoped Person identities through SHARED authority.'),
    ('PERSON_CREATE', 'Create tenant-scoped Person identities through SHARED authority; grants no product or account authority.')
  ) AS definitions(code, description)
  LOOP
    IF EXISTS (SELECT 1 FROM platform.permission WHERE permission_code=item.code AND description IS DISTINCT FROM item.description) THEN
      RAISE EXCEPTION 'Permission definition collision: %', item.code;
    END IF;
    INSERT INTO platform.permission(permission_code,description)
    VALUES(item.code,item.description) ON CONFLICT(permission_code) DO NOTHING;
  END LOOP;
END $$;

-- Trim surrounding ASCII spaces only; preserve case and internal characters.
-- Existing duplicates abort installation without exposing their identity values.
-- FORCE RLS still applies: migration tooling must examine all tenant rows.
-- Prevent writes between the collision check and index installation. Disabling
-- row filtering here makes insufficient migration privileges fail, not hide rows.
SET LOCAL row_security = off;
LOCK TABLE platform.person IN SHARE MODE;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM platform.person
    WHERE identity_type IS NOT NULL AND identity_value IS NOT NULL
    GROUP BY tenant_id, btrim(identity_type, ' '), btrim(identity_value, ' ')
    HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Existing normalized Person identifier collisions require controlled resolution before migration.';
  END IF;
END $$;
CREATE UNIQUE INDEX uq_person_tenant_identity_normalized
ON platform.person(tenant_id, btrim(identity_type, ' '), btrim(identity_value, ' '))
WHERE identity_type IS NOT NULL AND identity_value IS NOT NULL;
COMMIT;
