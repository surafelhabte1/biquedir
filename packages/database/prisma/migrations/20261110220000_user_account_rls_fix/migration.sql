-- FOR ALL covers SELECT as well, and Postgres ORs permissive policies together,
-- so the open write policy was cancelling the read restriction and every account
-- stayed visible. Writes are granted per command instead, leaving reads to the
-- read policy alone.
DROP POLICY IF EXISTS user_account_write ON platform.user_account;

CREATE POLICY user_account_insert ON platform.user_account
  FOR INSERT WITH CHECK (true);

CREATE POLICY user_account_update ON platform.user_account
  FOR UPDATE USING (true) WITH CHECK (true);

CREATE POLICY user_account_delete ON platform.user_account
  FOR DELETE USING (true);
