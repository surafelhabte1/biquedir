BEGIN;

-- Drop existing tables if they exist (from previous failed migration)
DROP TABLE IF EXISTS equb.payout_fulfillment CASCADE;
DROP TABLE IF EXISTS equb.payout_authorization CASCADE;
DROP TABLE IF EXISTS equb.payout CASCADE;

-- Create main payout tracking table
CREATE TABLE equb.payout (
  payout_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL,
  period int NOT NULL,
  amount numeric(19,4) NOT NULL,
  status text NOT NULL CHECK (status IN ('NO_WINNER', 'SELECTED', 'AUTHORIZED', 'FULFILLED', 'REJECTED')),
  winner_position int,
  winner_member_id uuid,
  selected_at timestamptz(6),
  selected_by text,
  selection_method text CHECK (selection_method IN ('RANDOM_DRAW', 'AGREED_ORDER', 'ROTATION')),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT fk_payout_cycle_scope
    FOREIGN KEY (tenant_id, equb_cycle_id)
    REFERENCES equb.cycle (tenant_id, equb_cycle_id),
  CONSTRAINT fk_payout_winner_person
    FOREIGN KEY (winner_member_id)
    REFERENCES platform.person (person_id),
  CONSTRAINT uq_payout_cycle_period
    UNIQUE (tenant_id, equb_cycle_id, period)
);

-- Create payout authorization table
CREATE TABLE equb.payout_authorization (
  authorization_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  payout_id uuid NOT NULL,
  authorized boolean NOT NULL,
  authorized_by text NOT NULL,
  authorized_at timestamptz(6) NOT NULL,
  notes text,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT fk_authorization_payout
    FOREIGN KEY (payout_id)
    REFERENCES equb.payout (payout_id) ON DELETE CASCADE
);

-- Create payout fulfillment table
CREATE TABLE equb.payout_fulfillment (
  fulfillment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  payout_id uuid NOT NULL,
  fulfilled boolean NOT NULL,
  fulfilled_by text NOT NULL,
  fulfilled_at timestamptz(6) NOT NULL,
  payment_method text NOT NULL CHECK (payment_method IN ('CASH', 'BANK_TRANSFER', 'MOBILE_MONEY')),
  payment_reference text,
  payment_evidence text,
  notes text,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT fk_fulfillment_payout
    FOREIGN KEY (payout_id)
    REFERENCES equb.payout (payout_id) ON DELETE CASCADE
);

-- Create indexes
CREATE INDEX ix_payout_cycle
  ON equb.payout (tenant_id, equb_cycle_id);

CREATE INDEX ix_payout_period
  ON equb.payout (tenant_id, equb_cycle_id, period);

CREATE INDEX ix_payout_status
  ON equb.payout (tenant_id, status);

CREATE INDEX ix_payout_winner
  ON equb.payout (tenant_id, winner_member_id)
  WHERE winner_member_id IS NOT NULL;

-- Enable RLS
ALTER TABLE equb.payout ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.payout FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON equb.payout
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

ALTER TABLE equb.payout_authorization ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.payout_authorization FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON equb.payout_authorization
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

ALTER TABLE equb.payout_fulfillment ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.payout_fulfillment FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON equb.payout_fulfillment
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

-- Grant permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.payout TO biquedir_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.payout_authorization TO biquedir_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.payout_fulfillment TO biquedir_app;

COMMIT;
