BEGIN;

CREATE TABLE equb.advance_round_payment (
  advance_round_payment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  cycle_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  payment_id uuid NOT NULL REFERENCES finance.payment(payment_id),
  round_no integer NOT NULL CHECK (round_no > 0),
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPLIED')),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  applied_at timestamptz(6),
  CONSTRAINT uq_equb_advance_round_position UNIQUE (tenant_id, equb_cycle_id, cycle_participation_id, round_no),
  CONSTRAINT ck_equb_advance_round_applied CHECK ((status = 'APPLIED' AND applied_at IS NOT NULL) OR (status = 'PENDING' AND applied_at IS NULL))
);

CREATE INDEX ix_equb_advance_round_pending
  ON equb.advance_round_payment (tenant_id, equb_cycle_id, round_no, status);

ALTER TABLE equb.advance_round_payment ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.advance_round_payment FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON equb.advance_round_payment
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.advance_round_payment TO biquedir_app;

COMMIT;
