BEGIN;

CREATE TABLE platform.subscription_plan (
  plan_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_code varchar(10) NOT NULL CHECK (product_code IN ('EDIR', 'EQUB')),
  name varchar(100) NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 100),
  description varchar(500),
  billing_interval varchar(20) NOT NULL CHECK (billing_interval IN ('MONTHLY', 'YEARLY', 'PER_CYCLE')),
  price_etb numeric(14,2) NOT NULL CHECK (price_etb >= 0),
  member_limit integer,
  participant_limit integer,
  status varchar(12) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  created_by_user_id uuid NOT NULL,
  updated_by_user_id uuid NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT ck_subscription_plan_product_billing_capacity CHECK (
    (product_code = 'EDIR' AND billing_interval IN ('MONTHLY', 'YEARLY') AND member_limit BETWEEN 1 AND 100000 AND participant_limit IS NULL)
    OR
    (product_code = 'EQUB' AND billing_interval = 'PER_CYCLE' AND participant_limit BETWEEN 1 AND 100000 AND member_limit IS NULL)
  ),
  CONSTRAINT uq_platform_subscription_plan_product_name UNIQUE (product_code, name)
);

CREATE INDEX ix_platform_subscription_plan_catalog
  ON platform.subscription_plan(product_code, status, created_at DESC);

ALTER TABLE platform.subscription_plan ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.subscription_plan FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_subscription_plan_catalog_access ON platform.subscription_plan
  FOR ALL TO biquedir_app
  USING (app.current_tenant_id() IS NULL)
  WITH CHECK (app.current_tenant_id() IS NULL);

GRANT SELECT, INSERT, UPDATE ON TABLE platform.subscription_plan TO biquedir_app;

COMMIT;
