BEGIN;

ALTER TABLE platform.subscription_assignment
  ADD COLUMN billing_mode varchar(12) NOT NULL DEFAULT 'PER_CYCLE';

ALTER TABLE platform.subscription_assignment
  ADD CONSTRAINT ck_platform_subscription_billing_mode CHECK (
    (product_code = 'EDIR' AND billing_mode = 'PER_CYCLE')
    OR (product_code = 'EQUB' AND billing_mode IN ('PER_CYCLE', 'PER_ROUND'))
  );

CREATE TABLE platform.subscription_installment (
  installment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  subscription_id uuid NOT NULL REFERENCES platform.subscription_assignment(subscription_id) ON DELETE CASCADE,
  installment_no integer NOT NULL CHECK (installment_no > 0),
  amount_etb numeric(14,2) NOT NULL CHECK (amount_etb > 0),
  due_after_round integer NOT NULL DEFAULT 0 CHECK (due_after_round >= 0),
  due_at timestamptz(6),
  status varchar(12) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'DUE', 'PAID')),
  paid_at timestamptz(6),
  paid_by_user_id uuid REFERENCES platform.user_account(user_id),
  payment_reference varchar(200),
  notes varchar(500),
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_platform_subscription_installment_no UNIQUE (subscription_id, installment_no),
  CONSTRAINT ck_platform_subscription_installment_paid CHECK (
    (status = 'PAID' AND paid_at IS NOT NULL AND paid_by_user_id IS NOT NULL)
    OR (status <> 'PAID' AND paid_at IS NULL AND paid_by_user_id IS NULL)
  )
);

CREATE INDEX ix_platform_subscription_installment_status
  ON platform.subscription_installment(tenant_id, subscription_id, status, installment_no);

ALTER TABLE platform.subscription_installment ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.subscription_installment FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_subscription_installment_access ON platform.subscription_installment
  FOR ALL TO biquedir_app
  USING (app.current_tenant_id() IS NULL OR tenant_id = app.current_tenant_id())
  WITH CHECK (app.current_tenant_id() IS NULL OR tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE ON TABLE platform.subscription_installment TO biquedir_app;

COMMIT;
