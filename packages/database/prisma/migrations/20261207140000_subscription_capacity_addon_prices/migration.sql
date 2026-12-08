BEGIN;

ALTER TABLE platform.subscription_plan
  ADD COLUMN additional_member_price_etb numeric(14, 2),
  ADD COLUMN additional_participant_price_etb numeric(14, 2);

ALTER TABLE platform.subscription_plan
  ADD CONSTRAINT ck_subscription_plan_addon_prices_nonnegative CHECK (
    (additional_member_price_etb IS NULL OR additional_member_price_etb >= 0)
    AND (additional_participant_price_etb IS NULL OR additional_participant_price_etb >= 0)
  );

COMMIT;
