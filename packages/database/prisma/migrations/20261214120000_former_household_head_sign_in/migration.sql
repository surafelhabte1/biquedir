-- A household head who has died and has a successor no longer signs in: the successor
-- signs in with their own account and sees the household's whole history. Sign-in runs
-- before any organization is chosen, so this reads households past row-level security.
CREATE OR REPLACE FUNCTION platform.is_former_household_head(p_auth_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO pg_catalog, platform, edir
AS $$
  SELECT EXISTS (
    SELECT 1
      FROM platform.user_account ua
      JOIN edir.membership m ON m.user_id = ua.user_id
     WHERE ua.auth_user_id = p_auth_user_id
       AND m.current_head_user_id IS NOT NULL
       AND m.current_head_user_id <> m.user_id
  );
$$;

REVOKE ALL ON FUNCTION platform.is_former_household_head(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.is_former_household_head(uuid) TO biquedir_app;
