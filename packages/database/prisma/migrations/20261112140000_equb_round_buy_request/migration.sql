BEGIN;

CREATE TABLE equb.round_buy_request (
  buy_request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL,
  round_no int NOT NULL,
  requester_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  requester_position int NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SELECTED', 'REJECTED', 'CANCELLED')),
  registered_at timestamptz(6) NOT NULL DEFAULT now(),
  resolved_at timestamptz(6),
  resolved_by uuid,
  notes text,
  CONSTRAINT fk_round_buy_request_cycle
    FOREIGN KEY (tenant_id, equb_cycle_id)
    REFERENCES equb.cycle (tenant_id, equb_cycle_id)
);

CREATE INDEX ix_round_buy_request_cycle_round
  ON equb.round_buy_request (tenant_id, equb_cycle_id, round_no, registered_at ASC);

ALTER TABLE equb.round_buy_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE equb.round_buy_request FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON equb.round_buy_request
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE equb.round_buy_request TO biquedir_app;

COMMIT;
