-- A display name names the human, not their membership, so it sits with the rest
-- of their identity. Holding one copy per tenant was the same duplication the
-- person table caused.
ALTER TABLE platform.user_account
  ADD COLUMN IF NOT EXISTS display_name text;

UPDATE platform.user_account ua
   SET display_name = src.display_name
  FROM (
    SELECT DISTINCT ON (user_id) user_id, display_name
      FROM platform.tenant_access
     WHERE display_name IS NOT NULL AND display_name <> ''
     ORDER BY user_id, created_at
  ) src
 WHERE src.user_id = ua.user_id AND ua.display_name IS NULL;

-- Every human has a name; an account carrying none is incomplete, so one is
-- derived rather than left null and guarded against at every call site.
UPDATE platform.user_account
   SET given_name = COALESCE(
         NULLIF(given_name, ''),
         NULLIF(split_part(COALESCE(display_name, ''), ' ', 1), ''),
         NULLIF(split_part(COALESCE(login_identifier, ''), '@', 1), ''),
         'Unnamed'
       )
 WHERE given_name IS NULL OR given_name = '';

UPDATE platform.user_account
   SET display_name = COALESCE(
         NULLIF(display_name, ''),
         NULLIF(btrim(concat_ws(' ', given_name, father_name, grandfather_name)), '')
       )
 WHERE display_name IS NULL OR display_name = '';

ALTER TABLE platform.user_account
  ALTER COLUMN given_name SET NOT NULL;

-- member_status stays: being withdrawn from one organization is not the same as
-- the account being closed.
ALTER TABLE platform.tenant_access
  DROP COLUMN IF EXISTS display_name;
