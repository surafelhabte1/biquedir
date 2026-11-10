BEGIN;

ALTER TABLE edir.contribution_schedule
  ADD COLUMN collection_time varchar(5) NOT NULL DEFAULT '09:00',
  ADD CONSTRAINT ck_edir_contribution_schedule_collection_time
    CHECK (collection_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

CREATE TABLE edir.contribution_reminder (
  reminder_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL,
  schedule_id uuid NOT NULL,
  period_start date NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT fk_edir_contribution_reminder_schedule
    FOREIGN KEY (tenant_id, edir_workspace_id, schedule_id)
    REFERENCES edir.contribution_schedule(tenant_id, edir_workspace_id, schedule_id)
    ON DELETE CASCADE,
  CONSTRAINT uq_edir_contribution_reminder_period
    UNIQUE (tenant_id, schedule_id, period_start)
);

CREATE INDEX ix_edir_contribution_reminder_workspace
  ON edir.contribution_reminder (tenant_id, edir_workspace_id, period_start);

ALTER TABLE edir.contribution_reminder ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.contribution_reminder FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.contribution_reminder
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE edir.contribution_reminder TO biquedir_app;

COMMIT;
