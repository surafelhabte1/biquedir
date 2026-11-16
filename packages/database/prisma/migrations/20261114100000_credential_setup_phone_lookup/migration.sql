-- Credential setup starts before a platform user is authenticated, so the
-- account row policy cannot yet use app.platform_user_id to find the account.
-- Expose only the matching account UUID to the setup service; it then sets the
-- normal user-discovery context before reading the account or its memberships.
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
     AND ua.phone IS NOT NULL
     AND platform.normalize_phone(ua.phone) = platform.normalize_phone(raw_phone)
   LIMIT 1
$$;

REVOKE ALL ON FUNCTION platform.credential_setup_user_by_phone(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.credential_setup_user_by_phone(text) TO biquedir_app;
