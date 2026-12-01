-- Approving a registration creates the secretary's platform.user_account as the biquedir_app
-- role, which is subject to RLS. Prisma's create() issues INSERT ... RETURNING, and the RETURNING
-- re-applies the SELECT (user_account_read) policy to the brand-new row. That row has no
-- auth_user_id link, is not the current platform user, and has no tenant_access yet, so it matches
-- none of the read conditions -> Postgres reports "new row violates row-level security policy".
--
-- The approval transaction already sets app.equb_approval_request_id / app.edir_approval_request_id
-- as its privileged-context signal (used by the registration uniqueness triggers). Allow
-- user_account reads while that signal is present so approval can read the account it just created
-- and look up an existing account by phone. The flags are transaction-local (set_config is_local),
-- so this never relaxes reads outside an approval transaction.
ALTER POLICY user_account_read ON platform.user_account
USING (
  (auth_user_id IS NOT NULL AND auth_user_id = app.current_auth_user_id())
  OR user_id = app.current_platform_user_id()
  OR EXISTS (
    SELECT 1 FROM platform.tenant_access ta
    WHERE ta.user_id = user_account.user_id
      AND ta.tenant_id = app.current_tenant_id()
      AND ta.access_status = 'ACTIVE'
  )
  OR NULLIF(current_setting('app.equb_approval_request_id', true), '') IS NOT NULL
  OR NULLIF(current_setting('app.edir_approval_request_id', true), '') IS NOT NULL
);
