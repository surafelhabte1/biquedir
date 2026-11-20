ALTER TABLE platform.subscription_plan
  DROP CONSTRAINT IF EXISTS uq_platform_subscription_plan_product_name;
