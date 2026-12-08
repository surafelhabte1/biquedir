BEGIN;

CREATE TABLE platform.subscription_plan_request (
  request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  product_code varchar(10) NOT NULL CHECK (product_code IN ('EDIR', 'EQUB')),
  edir_workspace_id uuid REFERENCES edir.workspace(edir_workspace_id),
  equb_cycle_id uuid REFERENCES equb.cycle(equb_cycle_id),
  plan_id uuid NOT NULL REFERENCES platform.subscription_plan(plan_id),
  billing_mode varchar(12) NOT NULL DEFAULT 'PER_CYCLE' CHECK (billing_mode IN ('PER_CYCLE', 'PER_ROUND')),
  amount_etb numeric(14,2) NOT NULL CHECK (amount_etb > 0),
  payment_method varchar(40) NOT NULL CHECK (payment_method IN ('CASH', 'MOBILE_TRANSFER', 'BRANCH_TRANSFER')),
  payment_date timestamptz(6) NOT NULL,
  payment_reference varchar(200),
  evidence_file_id uuid REFERENCES records.file_object(file_id),
  note varchar(500),
  status varchar(12) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  submitted_at timestamptz(6) NOT NULL DEFAULT now(),
  submitted_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  reviewed_at timestamptz(6),
  reviewed_by_user_id uuid REFERENCES platform.user_account(user_id),
  review_note varchar(500),
  assigned_subscription_id uuid REFERENCES platform.subscription_assignment(subscription_id),
  CONSTRAINT ck_subscription_plan_request_scope CHECK (
    (product_code = 'EDIR' AND edir_workspace_id IS NOT NULL AND equb_cycle_id IS NULL AND billing_mode = 'PER_CYCLE')
    OR
    (product_code = 'EQUB' AND edir_workspace_id IS NULL AND equb_cycle_id IS NOT NULL)
  ),
  CONSTRAINT ck_subscription_plan_request_review CHECK (
    (status = 'PENDING' AND reviewed_at IS NULL AND reviewed_by_user_id IS NULL AND assigned_subscription_id IS NULL)
    OR (status = 'APPROVED' AND reviewed_at IS NOT NULL AND reviewed_by_user_id IS NOT NULL AND assigned_subscription_id IS NOT NULL)
    OR (status = 'REJECTED' AND reviewed_at IS NOT NULL AND reviewed_by_user_id IS NOT NULL AND assigned_subscription_id IS NULL)
  )
);

CREATE INDEX ix_subscription_plan_request_tenant_status
  ON platform.subscription_plan_request(tenant_id, product_code, status, submitted_at DESC);
CREATE UNIQUE INDEX uq_subscription_plan_request_pending_edir
  ON platform.subscription_plan_request(edir_workspace_id) WHERE product_code = 'EDIR' AND status = 'PENDING';
CREATE UNIQUE INDEX uq_subscription_plan_request_pending_equb
  ON platform.subscription_plan_request(equb_cycle_id) WHERE product_code = 'EQUB' AND status = 'PENDING';

ALTER TABLE platform.subscription_plan_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.subscription_plan_request FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_subscription_plan_request_access ON platform.subscription_plan_request
  FOR ALL TO biquedir_app
  USING (app.current_tenant_id() IS NULL OR tenant_id = app.current_tenant_id())
  WITH CHECK (app.current_tenant_id() IS NULL OR tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE ON TABLE platform.subscription_plan_request TO biquedir_app;

COMMIT;
