BEGIN;

CREATE TABLE edir.contribution_advance_payment (
  advance_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL,
  schedule_id uuid NOT NULL,
  membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id) ON DELETE CASCADE,
  period_start date NOT NULL,
  payment_id uuid NOT NULL REFERENCES finance.payment(payment_id),
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  status varchar(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPLIED')),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  applied_at timestamptz(6),
  CONSTRAINT ck_edir_contribution_advance_applied_at CHECK (
    (status = 'PENDING' AND applied_at IS NULL) OR (status = 'APPLIED' AND applied_at IS NOT NULL)
  ),
  CONSTRAINT fk_edir_contribution_advance_workspace FOREIGN KEY (tenant_id, edir_workspace_id)
    REFERENCES edir.workspace(tenant_id, edir_workspace_id) ON DELETE CASCADE,
  CONSTRAINT fk_edir_contribution_advance_schedule FOREIGN KEY (tenant_id, edir_workspace_id, schedule_id)
    REFERENCES edir.contribution_schedule(tenant_id, edir_workspace_id, schedule_id) ON DELETE CASCADE,
  CONSTRAINT uq_edir_contribution_advance_member_period UNIQUE (tenant_id, schedule_id, period_start, membership_id)
);

CREATE INDEX ix_edir_contribution_advance_pending
  ON edir.contribution_advance_payment(tenant_id, edir_workspace_id, schedule_id, period_start, status);

ALTER TABLE edir.contribution_advance_payment ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.contribution_advance_payment FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.contribution_advance_payment
  USING (tenant_id::text = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id::text = current_setting('app.tenant_id', true));
GRANT SELECT, INSERT, UPDATE, DELETE ON edir.contribution_advance_payment TO biquedir_app;

COMMIT;
