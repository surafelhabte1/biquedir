BEGIN;

CREATE TABLE equb.cycle_request (
  equb_cycle_request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_workspace_id uuid NOT NULL,
  predecessor_cycle_id uuid,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  requested_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  reviewed_by_user_id uuid,
  review_note text,
  created_cycle_id uuid,
  requested_at timestamptz(6) NOT NULL DEFAULT now(),
  reviewed_at timestamptz(6),
  CONSTRAINT fk_equb_cycle_request_workspace
    FOREIGN KEY (tenant_id, equb_workspace_id)
    REFERENCES equb.workspace (tenant_id, equb_workspace_id)
);

CREATE INDEX ix_equb_cycle_request_status
  ON equb.cycle_request (tenant_id, equb_workspace_id, status);
CREATE INDEX ix_equb_cycle_request_pending
  ON equb.cycle_request (status);

-- Only one request may be open per workspace at a time.
CREATE UNIQUE INDEX uq_equb_cycle_request_open
  ON equb.cycle_request (tenant_id, equb_workspace_id)
  WHERE status = 'PENDING';

ALTER TABLE equb.cycle_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.cycle_request FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON equb.cycle_request
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.cycle_request TO biquedir_app;

COMMIT;
