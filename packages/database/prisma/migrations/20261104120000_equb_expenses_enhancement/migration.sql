BEGIN;

CREATE TABLE IF NOT EXISTS equb.cycle_expense (
  cycle_expense_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL,
  category text NOT NULL DEFAULT 'General',
  description text NOT NULL DEFAULT '',
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  incurred_at timestamptz(6) NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'RECORDED',
  recorded_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT fk_equb_cycle_expense_cycle_scope
    FOREIGN KEY (tenant_id, equb_cycle_id)
    REFERENCES equb.cycle (tenant_id, equb_cycle_id)
);

ALTER TABLE equb.cycle_expense ADD COLUMN IF NOT EXISTS round_no integer DEFAULT 1;
ALTER TABLE equb.cycle_expense ADD COLUMN IF NOT EXISTS expense_name text;
ALTER TABLE equb.cycle_expense ADD COLUMN IF NOT EXISTS evidence text;
ALTER TABLE equb.cycle_expense ADD COLUMN IF NOT EXISTS approval_status text DEFAULT 'PENDING_APPROVAL';
ALTER TABLE equb.cycle_expense ADD COLUMN IF NOT EXISTS reviewed_by_user_id uuid REFERENCES platform.user_account(user_id);
ALTER TABLE equb.cycle_expense ADD COLUMN IF NOT EXISTS reviewed_at timestamptz(6);
ALTER TABLE equb.cycle_expense ADD COLUMN IF NOT EXISTS review_notes text;

CREATE INDEX IF NOT EXISTS ix_equb_cycle_expense_round
  ON equb.cycle_expense (tenant_id, equb_cycle_id, round_no, incurred_at DESC);

ALTER TABLE equb.cycle_expense ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.cycle_expense FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON equb.cycle_expense;
CREATE POLICY tenant_isolation ON equb.cycle_expense
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.cycle_expense TO biquedir_app;

COMMIT;

