BEGIN;
ALTER TABLE edir.contribution_obligation ADD COLUMN reason text;
ALTER TABLE edir.contribution_obligation ADD COLUMN edir_workspace_id uuid;
UPDATE edir.contribution_obligation AS obligation
SET edir_workspace_id = membership.edir_workspace_id
FROM edir.membership AS membership
WHERE membership.tenant_id = obligation.tenant_id
  AND membership.edir_membership_id = obligation.edir_membership_id;
ALTER TABLE edir.contribution_obligation ALTER COLUMN edir_workspace_id SET NOT NULL;
ALTER TABLE edir.contribution_obligation ADD COLUMN edir_contribution_schedule_id uuid;
ALTER TABLE edir.contribution_obligation
  ADD CONSTRAINT fk_edir_obligation_workspace FOREIGN KEY (tenant_id, edir_workspace_id)
  REFERENCES edir.workspace (tenant_id, edir_workspace_id);
CREATE TABLE edir.contribution_schedule (
  schedule_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  edir_workspace_id uuid NOT NULL,
  version_no integer NOT NULL CHECK (version_no > 0),
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  interval text NOT NULL CHECK (interval IN ('WEEKLY','MONTHLY','QUARTERLY','YEARLY')),
  effective_from date NOT NULL,
  effective_to date,
  first_due_date date NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUPERSEDED')),
  created_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_edir_contribution_schedule_workspace_version UNIQUE (tenant_id, edir_workspace_id, version_no),
  CONSTRAINT uq_edir_contribution_schedule_identity UNIQUE (tenant_id, edir_workspace_id, schedule_id),
  CONSTRAINT fk_edir_contribution_schedule_workspace FOREIGN KEY (tenant_id, edir_workspace_id)
    REFERENCES edir.workspace (tenant_id, edir_workspace_id) ON DELETE CASCADE,
  CONSTRAINT ck_edir_contribution_schedule_dates CHECK (effective_to IS NULL OR effective_to > effective_from),
  CONSTRAINT ck_edir_contribution_schedule_due_date CHECK (first_due_date >= effective_from)
);
CREATE INDEX ix_edir_contribution_schedule_effective
  ON edir.contribution_schedule (tenant_id, edir_workspace_id, effective_from, effective_to);
ALTER TABLE edir.contribution_obligation
  ADD CONSTRAINT fk_edir_obligation_contribution_schedule
  FOREIGN KEY (tenant_id, edir_workspace_id, edir_contribution_schedule_id)
  REFERENCES edir.contribution_schedule (tenant_id, edir_workspace_id, schedule_id);
ALTER TABLE edir.contribution_schedule ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.contribution_schedule FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.contribution_schedule
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE edir.contribution_schedule TO biquedir_app;
CREATE OR REPLACE FUNCTION edir.check_contribution_obligation_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE m_tenant uuid; m_workspace uuid; r_tenant uuid; r_workspace uuid; s_tenant uuid; s_workspace uuid;
BEGIN
  SELECT tenant_id, edir_workspace_id INTO m_tenant, m_workspace
    FROM edir.membership WHERE edir_membership_id=NEW.edir_membership_id;
  SELECT tenant_id, edir_workspace_id INTO r_tenant, r_workspace
    FROM edir.rule_version WHERE edir_rule_version_id=NEW.edir_rule_version_id;
  IF NEW.edir_contribution_schedule_id IS NOT NULL THEN
    SELECT tenant_id, edir_workspace_id INTO s_tenant, s_workspace
      FROM edir.contribution_schedule WHERE schedule_id=NEW.edir_contribution_schedule_id;
  END IF;
  IF m_tenant IS NULL OR r_tenant IS NULL OR m_tenant <> NEW.tenant_id OR r_tenant <> NEW.tenant_id
     OR m_workspace <> r_workspace OR m_workspace <> NEW.edir_workspace_id
     OR (NEW.edir_contribution_schedule_id IS NOT NULL AND
         (s_tenant IS NULL OR s_workspace IS NULL OR s_tenant <> NEW.tenant_id OR s_workspace <> NEW.edir_workspace_id)) THEN
    RAISE EXCEPTION 'EDIR obligation membership/rule/schedule scope mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE UNIQUE INDEX uq_edir_recurring_contribution_period
  ON edir.contribution_obligation (tenant_id, edir_membership_id, edir_contribution_schedule_id, period_start)
  WHERE edir_contribution_schedule_id IS NOT NULL AND period_start IS NOT NULL;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('EDIR_CONTRIBUTION_READ', 'Read EDIR contribution obligations and recorded contributions within an authorized workspace.'),
    ('EDIR_CONTRIBUTION_CONFIGURE', 'Configure recurring EDIR contribution amounts and collection intervals.'),
    ('EDIR_CONTRIBUTION_RECORD', 'Record EDIR member obligations and collected contributions within an authorized workspace.')
  ) AS definitions(code, description)
  LOOP
    INSERT INTO platform.permission(permission_code, description)
      VALUES (item.code, item.description)
      ON CONFLICT (permission_code) DO NOTHING;
  END LOOP;
  INSERT INTO platform.role_permission(role_id, permission_id)
  SELECT role.role_id, permission.permission_id
  FROM platform.role
  JOIN platform.tenant ON tenant.tenant_id = role.tenant_id AND tenant.tenant_type = 'EDIR'
  CROSS JOIN platform.permission
  WHERE role.role_code IN ('TENANT_ADMIN', 'CHAIRPERSON')
    AND permission.permission_code IN ('EDIR_CONTRIBUTION_READ', 'EDIR_CONTRIBUTION_CONFIGURE', 'EDIR_CONTRIBUTION_RECORD')
  ON CONFLICT DO NOTHING;
END $$;
COMMIT;
