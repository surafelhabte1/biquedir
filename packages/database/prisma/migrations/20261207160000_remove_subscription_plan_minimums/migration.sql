BEGIN;

ALTER TABLE platform.subscription_plan
  DROP CONSTRAINT ck_subscription_plan_product_billing_capacity,
  DROP CONSTRAINT ck_subscription_plan_tenure,
  DROP COLUMN min_member_count,
  DROP COLUMN min_pool_etb,
  DROP COLUMN min_tenure_years;

ALTER TABLE platform.subscription_plan
  ADD CONSTRAINT ck_subscription_plan_product_billing_capacity CHECK (
    (product_code = 'EDIR' AND billing_interval IN ('MONTHLY', 'YEARLY')
      AND participant_limit IS NULL AND max_pool_etb IS NULL AND cycle_frequency IS NULL
      AND (member_limit IS NULL OR member_limit >= 1))
    OR
    (product_code = 'EQUB' AND billing_interval = 'PER_CYCLE'
      AND member_limit IS NULL
      AND (participant_limit IS NULL OR participant_limit >= 1)
      AND (max_pool_etb IS NULL OR max_pool_etb >= 0)
      AND cycle_frequency IN ('MONTHLY_BIWEEKLY', 'DAILY_WEEKLY', 'CUSTOM'))
  ),
  ADD CONSTRAINT ck_subscription_plan_tenure CHECK (
    max_tenure_years IS NULL OR max_tenure_years >= 0
  );

COMMIT;
