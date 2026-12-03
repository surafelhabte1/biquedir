BEGIN;

CREATE OR REPLACE FUNCTION platform.credential_setup_user_by_phone(raw_phone text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO pg_catalog, platform
AS $$
  SELECT ua.user_id
    FROM platform.user_account ua
   WHERE ua.account_status = 'ACTIVE'
     AND platform.normalize_phone(raw_phone) IN (
       platform.normalize_phone(ua.phone),
       platform.normalize_phone(ua.alternate_phone),
       platform.normalize_phone(ua.login_identifier)
     )
   ORDER BY CASE
     WHEN platform.normalize_phone(ua.phone) = platform.normalize_phone(raw_phone) THEN 0
     WHEN platform.normalize_phone(ua.login_identifier) = platform.normalize_phone(raw_phone) THEN 1
     ELSE 2
   END, ua.created_at
   LIMIT 1
$$;

REVOKE ALL ON FUNCTION platform.credential_setup_user_by_phone(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.credential_setup_user_by_phone(text) TO biquedir_app;

COMMIT;
