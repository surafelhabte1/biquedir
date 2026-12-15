-- EDIR plans may also bill every 3 months (QUARTERLY) or every 6 months (SEMI_ANNUAL).
-- Existing rows are unchanged; only the allowed values widen.

ALTER TABLE platform.subscription_plan DROP CONSTRAINT subscription_plan_billing_interval_check;
ALTER TABLE platform.subscription_plan ADD CONSTRAINT subscription_plan_billing_interval_check
  CHECK (billing_interval IN ('MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'YEARLY', 'PER_CYCLE'));

ALTER TABLE platform.subscription_plan DROP CONSTRAINT ck_subscription_plan_product_billing_capacity;
ALTER TABLE platform.subscription_plan ADD CONSTRAINT ck_subscription_plan_product_billing_capacity CHECK (
  (product_code = 'EDIR' AND billing_interval IN ('MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'YEARLY')
    AND participant_limit IS NULL AND max_pool_etb IS NULL AND cycle_frequency IS NULL
    AND (member_limit IS NULL OR member_limit >= 1))
  OR
  (product_code = 'EQUB' AND billing_interval = 'PER_CYCLE'
    AND member_limit IS NULL
    AND (participant_limit IS NULL OR participant_limit >= 1)
    AND (max_pool_etb IS NULL OR max_pool_etb >= 0)
    AND cycle_frequency IN ('MONTHLY_BIWEEKLY', 'DAILY_WEEKLY', 'CUSTOM'))
);

ALTER TABLE platform.subscription_assignment DROP CONSTRAINT subscription_assignment_billing_interval_check;
ALTER TABLE platform.subscription_assignment ADD CONSTRAINT subscription_assignment_billing_interval_check
  CHECK (billing_interval IN ('MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'YEARLY', 'PER_CYCLE'));

ALTER TABLE platform.subscription_assignment DROP CONSTRAINT ck_platform_subscription_assignment_scope;
ALTER TABLE platform.subscription_assignment ADD CONSTRAINT ck_platform_subscription_assignment_scope CHECK (
  (product_code = 'EDIR' AND edir_workspace_id IS NOT NULL AND equb_cycle_id IS NULL
    AND billing_interval IN ('MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'YEARLY'))
  OR
  (product_code = 'EQUB' AND edir_workspace_id IS NULL AND equb_cycle_id IS NOT NULL
    AND billing_interval = 'PER_CYCLE')
);
