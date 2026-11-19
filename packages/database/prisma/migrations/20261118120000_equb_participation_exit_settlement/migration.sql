BEGIN;

CREATE TABLE equb.participation_exit_settlement (
  exit_settlement_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  positions jsonb NOT NULL DEFAULT '[]'::jsonb,
  member_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  status text NOT NULL DEFAULT 'DUE' CHECK (status IN ('DUE', 'PAID', 'CANCELLED')),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  paid_at timestamptz(6),
  paid_by_user_id uuid REFERENCES platform.user_account(user_id),
  payment_method text,
  external_reference text,
  CONSTRAINT uq_equb_exit_settlement_member UNIQUE (tenant_id, equb_cycle_id, member_user_id),
  CONSTRAINT ck_equb_exit_settlement_paid_details CHECK (
    (status = 'PAID' AND paid_at IS NOT NULL AND paid_by_user_id IS NOT NULL AND payment_method IS NOT NULL)
    OR status <> 'PAID'
  )
);

CREATE INDEX ix_equb_exit_settlement_cycle_status
  ON equb.participation_exit_settlement (tenant_id, equb_cycle_id, status);

ALTER TABLE equb.participation_exit_settlement ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.participation_exit_settlement FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON equb.participation_exit_settlement
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.participation_exit_settlement TO biquedir_app;

COMMIT;
