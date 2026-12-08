BEGIN;

ALTER TABLE platform.subscription_plan_request
  ADD COLUMN requested_plan_snapshot jsonb;

UPDATE platform.subscription_plan_request r
SET requested_plan_snapshot = jsonb_build_object(
  'planId', p.plan_id,
  'productCode', p.product_code,
  'tierName', p.tier_name,
  'name', p.name,
  'description', p.description,
  'billingInterval', p.billing_interval,
  'priceEtb', p.price_etb::text,
  'memberLimit', p.member_limit,
  'maxPoolEtb', p.max_pool_etb::text,
  'participantLimit', p.participant_limit,
  'cycleFrequency', p.cycle_frequency,
  'maxTenureYears', p.max_tenure_years,
  'includedSms', p.included_sms,
  'features', p.features
)
FROM platform.subscription_plan p
WHERE p.plan_id = r.plan_id;

ALTER TABLE platform.subscription_plan_request
  ALTER COLUMN requested_plan_snapshot SET NOT NULL;

COMMIT;
