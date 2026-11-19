BEGIN;

-- Net income (income less expenses) handed out equally to the cycle's members at
-- close. One row per member position records the amount distributed.
CREATE TABLE equb.cycle_distribution (
  cycle_distribution_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  cycle_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  amount numeric(19,4) NOT NULL CHECK (amount >= 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  distributed_by_user_id uuid REFERENCES platform.user_account(user_id),
  distributed_at timestamptz(6) NOT NULL DEFAULT now(),
  created_at timestamptz(6) NOT NULL DEFAULT now()
);

CREATE INDEX ix_equb_cycle_distribution_cycle
  ON equb.cycle_distribution (tenant_id, equb_cycle_id);

-- A member receives at most one distribution per cycle.
CREATE UNIQUE INDEX uq_equb_cycle_distribution_member
  ON equb.cycle_distribution (tenant_id, equb_cycle_id, cycle_participation_id);

ALTER TABLE equb.cycle_distribution ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.cycle_distribution FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON equb.cycle_distribution
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.cycle_distribution TO biquedir_app;

COMMIT;
