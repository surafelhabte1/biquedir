BEGIN;

CREATE TABLE edir.family_relationship_request (
  request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  requester_person_id uuid NOT NULL REFERENCES platform.person(person_id),
  related_person_name text NOT NULL CHECK (length(btrim(related_person_name)) BETWEEN 2 AND 300),
  relationship_type text NOT NULL CHECK (relationship_type IN ('SPOUSE', 'CHILD', 'FATHER', 'MOTHER')),
  effective_from date NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  submitted_at timestamptz(6) NOT NULL DEFAULT now(),
  reviewed_at timestamptz(6),
  reviewed_by_user_id uuid REFERENCES platform.user_account(user_id),
  review_note text,
  CHECK ((status = 'PENDING' AND reviewed_at IS NULL AND reviewed_by_user_id IS NULL)
      OR (status IN ('APPROVED', 'REJECTED') AND reviewed_at IS NOT NULL AND reviewed_by_user_id IS NOT NULL))
);

CREATE INDEX ix_edir_family_request_member_status
  ON edir.family_relationship_request (edir_membership_id, status, submitted_at DESC);
CREATE INDEX ix_edir_family_request_workspace_status
  ON edir.family_relationship_request (tenant_id, edir_workspace_id, status, submitted_at DESC);
CREATE UNIQUE INDEX uq_edir_family_request_pending
  ON edir.family_relationship_request (edir_membership_id, lower(btrim(related_person_name)), relationship_type)
  WHERE status = 'PENDING';

ALTER TABLE edir.family_relationship_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.family_relationship_request FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.family_relationship_request
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE edir.family_relationship_request TO biquedir_app;

COMMIT;
