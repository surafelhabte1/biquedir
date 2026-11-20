BEGIN;

CREATE TABLE platform.subscription_assignment (
  subscription_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  product_code varchar(10) NOT NULL CHECK (product_code IN ('EDIR', 'EQUB')),
  plan_id uuid NOT NULL REFERENCES platform.subscription_plan(plan_id),
  edir_workspace_id uuid REFERENCES edir.workspace(edir_workspace_id),
  equb_cycle_id uuid REFERENCES equb.cycle(equb_cycle_id),
  billing_interval varchar(20) NOT NULL CHECK (billing_interval IN ('MONTHLY', 'YEARLY', 'PER_CYCLE')),
  price_etb numeric(14,2) NOT NULL CHECK (price_etb >= 0),
  plan_snapshot jsonb NOT NULL,
  status varchar(12) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ENDED')),
  started_at timestamptz(6) NOT NULL DEFAULT now(),
  ended_at timestamptz(6),
  assigned_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT ck_platform_subscription_assignment_scope CHECK (
    (product_code = 'EDIR' AND edir_workspace_id IS NOT NULL AND equb_cycle_id IS NULL AND billing_interval IN ('MONTHLY', 'YEARLY'))
    OR
    (product_code = 'EQUB' AND edir_workspace_id IS NULL AND equb_cycle_id IS NOT NULL AND billing_interval = 'PER_CYCLE')
  ),
  CONSTRAINT ck_platform_subscription_assignment_end CHECK ((status = 'ACTIVE' AND ended_at IS NULL) OR status = 'ENDED')
);

CREATE INDEX ix_platform_subscription_tenant_status
  ON platform.subscription_assignment(tenant_id, product_code, status);
CREATE INDEX ix_platform_subscription_edir_status
  ON platform.subscription_assignment(edir_workspace_id, status);
CREATE INDEX ix_platform_subscription_cycle_status
  ON platform.subscription_assignment(equb_cycle_id, status);
CREATE UNIQUE INDEX uq_platform_subscription_active_edir
  ON platform.subscription_assignment(edir_workspace_id) WHERE product_code = 'EDIR' AND status = 'ACTIVE';
CREATE UNIQUE INDEX uq_platform_subscription_active_cycle
  ON platform.subscription_assignment(equb_cycle_id) WHERE product_code = 'EQUB' AND status = 'ACTIVE';

ALTER TABLE platform.subscription_assignment ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.subscription_assignment FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_subscription_assignment_access ON platform.subscription_assignment
  FOR ALL TO biquedir_app
  USING (app.current_tenant_id() IS NULL OR tenant_id = app.current_tenant_id())
  WITH CHECK (app.current_tenant_id() IS NULL OR tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE ON TABLE platform.subscription_assignment TO biquedir_app;

-- Tenant-scoped approval transactions must be able to resolve an active catalog plan.
CREATE POLICY platform_subscription_plan_active_catalog_read ON platform.subscription_plan
  FOR SELECT TO biquedir_app
  USING (status = 'ACTIVE');

COMMIT;
