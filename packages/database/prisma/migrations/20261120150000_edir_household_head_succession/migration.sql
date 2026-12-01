BEGIN;

ALTER TABLE edir.membership
  ADD COLUMN current_head_user_id uuid;

ALTER TABLE edir.membership
  ADD CONSTRAINT fk_edir_membership_current_head
  FOREIGN KEY (current_head_user_id)
  REFERENCES platform.user_account(user_id);
CREATE INDEX ix_edir_membership_current_head_user
  ON edir.membership (current_head_user_id)
  WHERE current_head_user_id IS NOT NULL;

CREATE TABLE edir.household_head_succession (
  succession_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  previous_head_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  successor_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  actor_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  previous_head_name text NOT NULL,
  successor_name text NOT NULL,
  previous_phone text,
  successor_phone text NOT NULL,
  effective_at timestamptz(6) NOT NULL DEFAULT now(),
  recorded_at timestamptz(6) NOT NULL DEFAULT now(),
  CHECK (previous_head_user_id <> successor_user_id)
);

CREATE INDEX ix_edir_household_head_succession
  ON edir.household_head_succession (edir_membership_id, recorded_at DESC);

ALTER TABLE edir.household_head_succession ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.household_head_succession FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.household_head_succession
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT ON TABLE edir.household_head_succession TO biquedir_app;

CREATE TABLE auth.login_identifier_alias (
  alias_username text PRIMARY KEY,
  auth_user_id uuid NOT NULL REFERENCES auth."user"(id) ON DELETE CASCADE,
  created_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX ix_login_identifier_alias_user
  ON auth.login_identifier_alias (auth_user_id);
GRANT SELECT, INSERT ON TABLE auth.login_identifier_alias TO biquedir_app;

COMMIT;
