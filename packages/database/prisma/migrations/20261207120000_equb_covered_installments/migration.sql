BEGIN;

ALTER TABLE platform.subscription_installment
  DROP CONSTRAINT IF EXISTS ck_platform_subscription_installment_status;

ALTER TABLE platform.subscription_installment
  ADD CONSTRAINT ck_platform_subscription_installment_status
  CHECK (status IN ('SCHEDULED', 'DUE', 'SUBMITTED', 'REJECTED', 'PAID', 'COVERED'));

ALTER TABLE platform.subscription_installment
  DROP CONSTRAINT IF EXISTS subscription_installment_amount_etb_check;

ALTER TABLE platform.subscription_installment
  ADD CONSTRAINT ck_platform_subscription_installment_amount
  CHECK (amount_etb > 0 OR (amount_etb = 0 AND status = 'COVERED'));

COMMIT;
