-- One account per human, referenced by every tenant membership.
--
-- Identity belongs to the person, not to one organization: their name, numbers,
-- email and national id are the same everywhere, so they move onto the account
-- and stop being copied per tenant. Copying them per tenant is what allowed one
-- member to exist three times over.

ALTER TABLE platform.user_account
  ADD COLUMN IF NOT EXISTS given_name       text,
  ADD COLUMN IF NOT EXISTS father_name      text,
  ADD COLUMN IF NOT EXISTS grandfather_name text,
  ADD COLUMN IF NOT EXISTS phone            text,
  ADD COLUMN IF NOT EXISTS alternate_phone  text,
  ADD COLUMN IF NOT EXISTS email            text,
  ADD COLUMN IF NOT EXISTS identity_type    text,
  ADD COLUMN IF NOT EXISTS identity_value   text;

-- A member recorded in the book may have no number yet, so they are a known
-- identity that cannot sign in rather than no identity at all.
ALTER TABLE platform.user_account
  ALTER COLUMN login_identifier DROP NOT NULL;

-- Carry the existing accounts' identifier into the field it actually holds.
UPDATE platform.user_account
   SET phone = login_identifier
 WHERE phone IS NULL AND login_identifier LIKE '+%';

UPDATE platform.user_account
   SET email = login_identifier
 WHERE email IS NULL AND login_identifier LIKE '%@%';

-- Uniqueness is what makes duplicates impossible; partial so that a member
-- without a number, or without a national id, is still allowed.
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_account_phone
  ON platform.user_account (phone) WHERE phone IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_account_email
  ON platform.user_account (lower(email)) WHERE email IS NOT NULL;

-- A national id identifies one human across every organization, unlike the
-- per-tenant index on platform.person which let the same id be two people.
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_account_identity
  ON platform.user_account (btrim(identity_type), btrim(identity_value))
  WHERE identity_type IS NOT NULL AND identity_value IS NOT NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON platform.user_account TO biquedir_app;
