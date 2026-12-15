-- Who already uses this phone number, anywhere on the platform?
--
-- Used when an EDIR registers a family member or a household successor with a
-- phone number. The account table is row-protected per organization, so a normal
-- read cannot see a person who belongs to another organization (for example an
-- EQUB member). Without this, the EDIR would create a duplicate person and the
-- successor could not use the account they already have.
--
-- A number can be a person's main phone, alternate phone, sign-in number, or a
-- kept sign-in number of a household (auth.login_identifier_alias). The answer is
-- the person, whether they already belong to the caller's organization, and
-- whether they can already sign in, so the administrator can confirm it is the
-- same person before linking.
CREATE OR REPLACE FUNCTION platform.find_person_by_phone(
  raw_phone text,
  for_tenant uuid
)
RETURNS TABLE (
  user_id          uuid,
  in_tenant        boolean,
  given_name       text,
  father_name      text,
  grandfather_name text,
  has_sign_in      boolean,
  matched_on       text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, platform
AS $$
DECLARE
  wanted text := platform.normalize_phone(raw_phone);
  wanted_username text := regexp_replace(coalesce(platform.normalize_phone(raw_phone), ''), '\D', '', 'g');
BEGIN
  IF wanted IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH matches AS (
    SELECT ua.user_id, 0 AS rank, 'PHONE'::text AS matched_on
      FROM platform.user_account ua
     WHERE platform.normalize_phone(ua.phone) = wanted
    UNION ALL
    SELECT ua.user_id, 1, 'SIGN_IN'
      FROM platform.user_account ua
     WHERE platform.normalize_phone(ua.login_identifier) = wanted
    UNION ALL
    SELECT ua.user_id, 2, 'SIGN_IN'
      FROM auth."user" au
      JOIN platform.user_account ua ON ua.auth_user_id = au.id
     WHERE au.username = wanted_username
    UNION ALL
    SELECT ua.user_id, 3, 'HOUSEHOLD_NUMBER'
      FROM auth.login_identifier_alias alias
      JOIN platform.user_account ua ON ua.auth_user_id = alias.auth_user_id
     WHERE alias.alias_username = wanted_username
    UNION ALL
    SELECT ua.user_id, 4, 'ALTERNATE_PHONE'
      FROM platform.user_account ua
     WHERE platform.normalize_phone(ua.alternate_phone) = wanted
  ), best AS (
    SELECT m.user_id, m.matched_on
      FROM matches m
     ORDER BY m.rank
     LIMIT 1
  )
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
         ua.auth_user_id IS NOT NULL,
         best.matched_on
    FROM best
    JOIN platform.user_account ua ON ua.user_id = best.user_id;
END
$$;

REVOKE ALL ON FUNCTION platform.find_person_by_phone(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.find_person_by_phone(text, uuid) TO biquedir_app;
