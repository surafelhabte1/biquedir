-- The lookup by phone also reports the person's approved profile photo, so an
-- officer adding someone who already has one (from another EDIR or EQUB) sees it
-- and is not asked to upload a new one. The photo is one more way to confirm the
-- number belongs to the person in front of them, like the name already returned.
-- Adding columns changes the return type, so the function is recreated.
DROP FUNCTION IF EXISTS platform.resolve_member_by_phone(text, uuid);

CREATE FUNCTION platform.resolve_member_by_phone(
  raw_phone text,
  for_tenant uuid
)
RETURNS TABLE (
  user_id                  uuid,
  in_tenant                boolean,
  given_name               text,
  father_name              text,
  grandfather_name         text,
  phone                    text,
  alternate_phone          text,
  email                    text,
  profile_photo_key        text,
  profile_photo_media_type text,
  profile_photo_updated_at timestamptz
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
         ua.email,
         ua.profile_photo_key::text,
         ua.profile_photo_media_type::text,
         ua.profile_photo_updated_at
    FROM platform.user_account ua
   WHERE platform.normalize_phone(ua.phone) = wanted
   LIMIT 1;
END $$;

REVOKE ALL ON FUNCTION platform.resolve_member_by_phone(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.resolve_member_by_phone(text, uuid) TO biquedir_app;
