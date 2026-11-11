-- Adding a member starts from their number. The account table is row-protected,
-- so an account belonging to another organization is invisible to a normal read
-- and the caller could neither find it nor reuse it: they would hit the unique
-- phone index and be told the number already exists, with no way forward.
--
-- This answers the one narrow question "does this number already have an
-- account, and is that person already here?" It returns the identity only when
-- the caller's own organization already knows them; otherwise just enough to
-- link the account, never the name.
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
         shared.is_member,
         CASE WHEN shared.is_member THEN ua.given_name END,
         CASE WHEN shared.is_member THEN ua.father_name END,
         CASE WHEN shared.is_member THEN ua.grandfather_name END,
         CASE WHEN shared.is_member THEN ua.phone END,
         CASE WHEN shared.is_member THEN ua.alternate_phone END,
         CASE WHEN shared.is_member THEN ua.email END
    FROM platform.user_account ua
    CROSS JOIN LATERAL (
      SELECT EXISTS (
        SELECT 1 FROM platform.tenant_access ta
         WHERE ta.user_id = ua.user_id
           AND ta.tenant_id = for_tenant
           AND ta.access_status = 'ACTIVE'
      ) AS is_member
    ) shared
   WHERE ua.phone = wanted
   LIMIT 1;
END $$;

REVOKE ALL ON FUNCTION platform.resolve_member_by_phone(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.resolve_member_by_phone(text, uuid) TO biquedir_app;
