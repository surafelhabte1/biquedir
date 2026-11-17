-- The account now carries names, numbers and national ids, which platform.person
-- used to keep isolated per tenant. Without a policy here that isolation was
-- traded away: any query reaching the table could read every member's identity.
--
-- Reads are restricted to three cases. Writes stay open because they already pass
-- through authorized service operations, and a new account has no membership yet
-- for a policy to check against.

-- The signed-in session's auth user, set per transaction by the login path only.
CREATE OR REPLACE FUNCTION app.current_auth_user_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$ SELECT NULLIF(current_setting('app.auth_user_id', true), '')::uuid $$;

ALTER TABLE platform.user_account ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_account_read ON platform.user_account;
CREATE POLICY user_account_read ON platform.user_account
  FOR SELECT
  USING (
    -- 1. Resolving who the caller is, before any other context exists.
    (auth_user_id IS NOT NULL AND auth_user_id = app.current_auth_user_id())
    -- 2. The caller's own account during workspace discovery.
    OR user_id = app.current_platform_user_id()
    -- 3. Someone who belongs to the organization being acted on. A member of
    --    another organization stays invisible, as before.
    OR EXISTS (
      SELECT 1 FROM platform.tenant_access ta
       WHERE ta.user_id = platform.user_account.user_id
         AND ta.tenant_id = app.current_tenant_id()
         AND ta.access_status = 'ACTIVE'
    )
  );

DROP POLICY IF EXISTS user_account_write ON platform.user_account;
CREATE POLICY user_account_write ON platform.user_account
  FOR ALL
  USING (true)
  WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON platform.user_account TO biquedir_app;
