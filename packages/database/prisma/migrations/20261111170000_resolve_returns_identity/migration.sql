-- Name, numbers and national id belong to the human, not to one organization, so
-- a lookup by exact phone number returns them whichever organizations the person
-- already belongs to.
--
-- Withholding the name was worse than showing it: the officer has already typed
-- the number, and with nothing to confirm against, one mistyped digit silently
-- links a stranger's account into their register with no way to notice. The name
-- is the only check available at that moment.
--
-- Direct reads of platform.user_account stay restricted by its row policy. This
-- function is the one deliberate way through, it runs only for an officer with
-- permission to add members, and each call is recorded.
CREATE OR REPLACE FUNCTION platform.resolve_member_by_phone(
  raw_phone text,
  for_tenant uuid
)
RETURNS TABLE (
  user_id          uuid,
  in_tenant        boolean,
  given_name       text,
  father_name      text,
  grandfather_name text,
  phone            text,
  alternate_phone  text,
  email            text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, platform
AS $$
DECLARE
  wanted text := platform.normalize_phone(raw_phone);
BEGIN
  IF wanted IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT ua.user_id,
         EXISTS (
           SELECT 1 FROM platform.tenant_access ta
            WHERE ta.user_id = ua.user_id
              AND ta.tenant_id = for_tenant
              AND ta.access_status = 'ACTIVE'
         ),
         ua.given_name,
         ua.father_name,
         ua.grandfather_name,
         ua.phone,
         ua.alternate_phone,
         ua.email
    FROM platform.user_account ua
   WHERE platform.normalize_phone(ua.phone) = wanted
   LIMIT 1;
END $$;

REVOKE ALL ON FUNCTION platform.resolve_member_by_phone(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.resolve_member_by_phone(text, uuid) TO biquedir_app;
