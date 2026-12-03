-- The payout table is intentionally managed with raw SQL rather than a Prisma
-- model. A generated schema migration dropped it, while the EQUB API continues
-- to read and write payout records. Restore its current runtime schema safely.
CREATE TABLE IF NOT EXISTS equb.payout (
  payout_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL,
  period integer NOT NULL,
  amount numeric(19,4) NOT NULL,
  status text NOT NULL CHECK (status IN ('NO_WINNER', 'SELECTED', 'AUTHORIZED', 'FULFILLED', 'REJECTED')),
  winner_position integer,
  winner_member_id uuid,
  selected_at timestamptz(6),
  selected_by text,
  selection_method text CHECK (selection_method IN ('RANDOM_DRAW', 'AGREED_ORDER', 'ROTATION')),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT fk_payout_cycle_scope
    FOREIGN KEY (tenant_id, equb_cycle_id)
    REFERENCES equb.cycle (tenant_id, equb_cycle_id),
  CONSTRAINT fk_payout_winner_user
    FOREIGN KEY (winner_member_id)
    REFERENCES platform.user_account (user_id),
  CONSTRAINT uq_payout_cycle_period
    UNIQUE (tenant_id, equb_cycle_id, period)
);

CREATE INDEX IF NOT EXISTS ix_payout_cycle
  ON equb.payout (tenant_id, equb_cycle_id);
CREATE INDEX IF NOT EXISTS ix_payout_period
  ON equb.payout (tenant_id, equb_cycle_id, period);
CREATE INDEX IF NOT EXISTS ix_payout_status
  ON equb.payout (tenant_id, status);
CREATE INDEX IF NOT EXISTS ix_payout_winner
  ON equb.payout (tenant_id, winner_member_id)
  WHERE winner_member_id IS NOT NULL;

ALTER TABLE equb.payout ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.payout FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON equb.payout;
CREATE POLICY tenant_isolation ON equb.payout
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.payout TO biquedir_app;
