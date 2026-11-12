-- One account per human, built from the person rows that exist today.
--
-- A person row was per tenant, so the same human appeared once per organization
-- they belonged to. Grouping those rows onto a single account is what makes
-- "one user, many tenant memberships" true in the data and not just intended.

-- A single normalizer, so the database and the application agree on what counts
-- as the same number. 0911... and +251911... are one identity.
CREATE OR REPLACE FUNCTION platform.normalize_phone(raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN raw IS NULL THEN NULL
    WHEN regexp_replace(raw, '\D', '', 'g') = '' THEN NULL
    WHEN left(regexp_replace(raw, '\D', '', 'g'), 1) = '0'
      THEN '+251' || substr(regexp_replace(raw, '\D', '', 'g'), 2)
    ELSE '+' || regexp_replace(raw, '\D', '', 'g')
  END
$$;

-- Normalize what is already stored so matching is exact from here on.
UPDATE platform.person
   SET phone = platform.normalize_phone(phone)
 WHERE phone IS NOT NULL AND phone <> platform.normalize_phone(phone);

UPDATE platform.user_account
   SET phone = platform.normalize_phone(phone)
 WHERE phone IS NOT NULL AND phone <> platform.normalize_phone(phone);

-- The mapping every later step reads. Kept until the person table is dropped.
CREATE TABLE IF NOT EXISTS platform.person_user_map (
  person_id uuid PRIMARY KEY,
  user_id   uuid NOT NULL REFERENCES platform.user_account (user_id)
);

-- 1. Reuse an account that already carries this national identity. This must
--    precede tenant-access and phone matching: legacy person rows can have a
--    different phone (or an old tenant-specific account) while still referring
--    to the same person. Inserting another account would violate the global
--    identity index created by 20261110120000_account_identity_fields.
INSERT INTO platform.person_user_map (person_id, user_id)
SELECT p.person_id, ua.user_id
  FROM platform.person p
  JOIN platform.user_account ua
    ON btrim(ua.identity_type) = btrim(p.identity_type)
   AND btrim(ua.identity_value) = btrim(p.identity_value)
 WHERE p.identity_type IS NOT NULL
   AND p.identity_value IS NOT NULL
ON CONFLICT (person_id) DO NOTHING;

-- 2. A person already linked to an account through tenant_access keeps it.
INSERT INTO platform.person_user_map (person_id, user_id)
SELECT DISTINCT ON (ta.person_id) ta.person_id, ta.user_id
  FROM platform.tenant_access ta
  JOIN platform.person p ON p.person_id = ta.person_id
 WHERE ta.person_id IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM platform.person_user_map m WHERE m.person_id = ta.person_id
   )
 ORDER BY ta.person_id, ta.created_at
ON CONFLICT (person_id) DO NOTHING;

-- 3. A legacy person row may not have a tenant_access row of its own while
--    another row for the same national identity already does. Reuse that known
--    account before creating accounts for the remaining rows.
INSERT INTO platform.person_user_map (person_id, user_id)
SELECT DISTINCT ON (p.person_id) p.person_id, known.user_id
  FROM platform.person p
  JOIN platform.person same_identity
    ON same_identity.person_id <> p.person_id
   AND btrim(same_identity.identity_type) = btrim(p.identity_type)
   AND btrim(same_identity.identity_value) = btrim(p.identity_value)
  JOIN platform.person_user_map known ON known.person_id = same_identity.person_id
 WHERE p.identity_type IS NOT NULL
   AND p.identity_value IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM platform.person_user_map m WHERE m.person_id = p.person_id
   )
 ORDER BY p.person_id, known.user_id, same_identity.person_id
ON CONFLICT (person_id) DO NOTHING;

-- 4. A person whose number already belongs to an account joins that account.
INSERT INTO platform.person_user_map (person_id, user_id)
SELECT p.person_id, ua.user_id
  FROM platform.person p
  JOIN platform.user_account ua ON ua.phone = p.phone
 WHERE p.phone IS NOT NULL
   AND NOT EXISTS (
     SELECT 1 FROM platform.person_user_map m WHERE m.person_id = p.person_id
   )
ON CONFLICT (person_id) DO NOTHING;

-- 5. Everyone else is grouped by identity, number, or by full name when no
--    identifier was ever recorded, so one human does not become several accounts.
CREATE TEMP TABLE _remaining ON COMMIT DROP AS
SELECT p.person_id,
       p.given_name, p.father_name, p.grandfather_name,
       p.phone, p.email, p.identity_type, p.identity_value,
       COALESCE(
         CASE
           WHEN p.identity_type IS NOT NULL AND p.identity_value IS NOT NULL
           THEN 'identity:' || lower(btrim(p.identity_type)) || ':' || btrim(p.identity_value)
         END,
         'phone:' || p.phone,
         'name:' || lower(btrim(concat_ws(' ', p.given_name, p.father_name, p.grandfather_name)))
       ) AS ident
  FROM platform.person p
 WHERE NOT EXISTS (SELECT 1 FROM platform.person_user_map m WHERE m.person_id = p.person_id);

-- Carried only while the mapping is built, then removed.
ALTER TABLE platform.user_account ADD COLUMN IF NOT EXISTS migrate_ident text;

INSERT INTO platform.user_account (
  login_identifier, phone, given_name, father_name, grandfather_name,
  email, identity_type, identity_value, account_status, migrate_ident
)
SELECT DISTINCT ON (r.ident)
       r.phone,                      -- null when unknown: a known human who cannot sign in yet
       r.phone,
       r.given_name, r.father_name, r.grandfather_name,
       r.email, r.identity_type, r.identity_value,
       'ACTIVE',
       r.ident
  FROM _remaining r
 ORDER BY r.ident, r.person_id;

INSERT INTO platform.person_user_map (person_id, user_id)
SELECT r.person_id, ua.user_id
  FROM _remaining r
  JOIN platform.user_account ua ON ua.migrate_ident = r.ident
ON CONFLICT (person_id) DO NOTHING;

ALTER TABLE platform.user_account DROP COLUMN migrate_ident;

-- 6. Fill in identity details on accounts that were created before this change.
UPDATE platform.user_account ua
   SET given_name       = COALESCE(ua.given_name, p.given_name),
       father_name      = COALESCE(ua.father_name, p.father_name),
       grandfather_name = COALESCE(ua.grandfather_name, p.grandfather_name),
       phone            = COALESCE(ua.phone, p.phone),
       alternate_phone  = COALESCE(ua.alternate_phone, p.alternate_phone),
       email            = COALESCE(ua.email, p.email),
       identity_type    = COALESCE(ua.identity_type, p.identity_type),
       identity_value   = COALESCE(ua.identity_value, p.identity_value)
  FROM platform.person_user_map m
  JOIN platform.person p ON p.person_id = m.person_id
 WHERE m.user_id = ua.user_id;

-- Every person must now resolve to exactly one account, or the later steps would
-- silently drop records.
DO $$
DECLARE missing integer;
BEGIN
  SELECT count(*) INTO missing
    FROM platform.person p
   WHERE NOT EXISTS (SELECT 1 FROM platform.person_user_map m WHERE m.person_id = p.person_id);
  IF missing > 0 THEN
    RAISE EXCEPTION 'account mapping incomplete: % person row(s) unmapped', missing;
  END IF;
END $$;

GRANT SELECT ON platform.person_user_map TO biquedir_app;
