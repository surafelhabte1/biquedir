BEGIN;

CREATE TABLE equb.cycle_income (
  cycle_income_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL,
  round_no int,
  source text NOT NULL DEFAULT 'ROUND_SALE' CHECK (source IN ('ROUND_SALE', 'OTHER')),
  description text,
  buyer_position int,
  payout_id uuid,
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  recorded_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT fk_equb_cycle_income_cycle_scope
    FOREIGN KEY (tenant_id, equb_cycle_id)
    REFERENCES equb.cycle (tenant_id, equb_cycle_id)
);

CREATE INDEX ix_equb_cycle_income_time
  ON equb.cycle_income (tenant_id, equb_cycle_id, created_at DESC);
CREATE INDEX ix_equb_cycle_income_round
  ON equb.cycle_income (tenant_id, equb_cycle_id, round_no);

ALTER TABLE equb.cycle_income ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.cycle_income FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON equb.cycle_income
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.cycle_income TO biquedir_app;

COMMIT;
