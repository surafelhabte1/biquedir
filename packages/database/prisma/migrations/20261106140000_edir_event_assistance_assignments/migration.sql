BEGIN;

DROP INDEX IF EXISTS edir.ix_edir_obligation_death_event;
ALTER TABLE edir.contribution_obligation
  DROP CONSTRAINT IF EXISTS fk_edir_obligation_death_event,
  DROP COLUMN IF EXISTS death_event_id;

CREATE TABLE edir.event_assistance_assignment (
  assignment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL,
  death_event_id uuid NOT NULL REFERENCES edir.death_event(death_event_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  activity_type text NOT NULL CHECK (activity_type IN ('COOKING', 'SERVING', 'CLEANUP', 'TRANSPORT', 'SETUP', 'OTHER')),
  note text CHECK (note IS NULL OR length(note) <= 500),
  status text NOT NULL DEFAULT 'ASSIGNED' CHECK (status IN ('ASSIGNED', 'COMPLETED', 'CANCELLED')),
  assigned_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT fk_edir_event_assistance_workspace
    FOREIGN KEY (tenant_id, edir_workspace_id)
    REFERENCES edir.workspace(tenant_id, edir_workspace_id),
  CONSTRAINT uq_edir_event_assistance_member_activity
    UNIQUE (death_event_id, edir_membership_id, activity_type),
  CONSTRAINT ck_edir_event_assistance_other_note
    CHECK (activity_type <> 'OTHER' OR length(btrim(note)) > 0)
);

CREATE INDEX ix_edir_event_assistance_event
  ON edir.event_assistance_assignment (tenant_id, death_event_id);
CREATE INDEX ix_edir_event_assistance_member
  ON edir.event_assistance_assignment (tenant_id, edir_membership_id, status);

ALTER TABLE edir.event_assistance_assignment ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.event_assistance_assignment FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.event_assistance_assignment
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE edir.event_assistance_assignment TO biquedir_app;

COMMIT;
