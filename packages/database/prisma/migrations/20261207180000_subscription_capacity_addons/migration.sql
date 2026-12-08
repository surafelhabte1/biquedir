BEGIN;

ALTER TABLE platform.subscription_plan_request
  ADD COLUMN request_type varchar(20) NOT NULL DEFAULT 'PLAN_CHANGE',
  ADD COLUMN member_capacity_added integer NOT NULL DEFAULT 0,
  ADD COLUMN participant_capacity_added integer NOT NULL DEFAULT 0,
  ADD COLUMN sms_capacity_added integer NOT NULL DEFAULT 0,
  ADD COLUMN capacity_period_key varchar(7);

ALTER TABLE platform.subscription_plan_request
  ADD CONSTRAINT ck_subscription_plan_request_type CHECK (request_type IN ('PLAN_CHANGE', 'CAPACITY_ADDON')),
  ADD CONSTRAINT ck_subscription_plan_request_capacity_nonnegative CHECK (
    member_capacity_added >= 0 AND participant_capacity_added >= 0 AND sms_capacity_added >= 0
  ),
  ADD CONSTRAINT ck_subscription_plan_request_capacity_shape CHECK (
    (request_type = 'PLAN_CHANGE' AND member_capacity_added = 0 AND participant_capacity_added = 0 AND sms_capacity_added = 0 AND capacity_period_key IS NULL)
    OR
    (request_type = 'CAPACITY_ADDON' AND (member_capacity_added > 0 OR participant_capacity_added > 0 OR sms_capacity_added > 0)
      AND (
        (product_code = 'EDIR' AND participant_capacity_added = 0
          AND ((sms_capacity_added = 0 AND capacity_period_key IS NULL)
            OR (sms_capacity_added > 0 AND capacity_period_key IS NOT NULL AND capacity_period_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')))
        OR (product_code = 'EQUB' AND member_capacity_added = 0 AND capacity_period_key IS NULL)
      ))
  );

CREATE INDEX ix_subscription_plan_request_subscription_addons
  ON platform.subscription_plan_request(assigned_subscription_id, status, request_type, capacity_period_key)
  WHERE status = 'APPROVED' AND request_type = 'CAPACITY_ADDON';

COMMIT;
