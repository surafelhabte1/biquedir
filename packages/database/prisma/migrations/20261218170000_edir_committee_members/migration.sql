BEGIN;

CREATE TABLE edir.committee_member (
  committee_member_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id) ON DELETE CASCADE,
  committee_id uuid NOT NULL REFERENCES edir.committee(committee_id) ON DELETE CASCADE,
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id) ON DELETE CASCADE,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_edir_committee_member
    UNIQUE (tenant_id, edir_workspace_id, committee_id, edir_membership_id)
);

CREATE INDEX ix_edir_committee_member
  ON edir.committee_member (tenant_id, edir_workspace_id, committee_id);

ALTER TABLE edir.committee_member ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.committee_member FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.committee_member
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE edir.committee_member TO biquedir_app;

COMMIT;
