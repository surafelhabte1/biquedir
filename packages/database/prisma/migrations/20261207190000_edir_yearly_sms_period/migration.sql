BEGIN;

ALTER TABLE platform.subscription_plan_request
  DROP CONSTRAINT ck_subscription_plan_request_capacity_shape,
  ALTER COLUMN capacity_period_key TYPE varchar(16);

ALTER TABLE platform.subscription_plan_request
  ADD CONSTRAINT ck_subscription_plan_request_capacity_shape CHECK (
    (request_type = 'PLAN_CHANGE' AND member_capacity_added = 0 AND participant_capacity_added = 0 AND sms_capacity_added = 0 AND capacity_period_key IS NULL)
    OR
    (request_type = 'CAPACITY_ADDON' AND (member_capacity_added > 0 OR participant_capacity_added > 0 OR sms_capacity_added > 0)
      AND (
        (product_code = 'EDIR' AND participant_capacity_added = 0
          AND ((sms_capacity_added = 0 AND capacity_period_key IS NULL)
            OR (sms_capacity_added > 0 AND capacity_period_key IS NOT NULL
              AND (capacity_period_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'
                OR capacity_period_key ~ '^Y:[0-9]{4}-(0[1-9]|1[0-2])-[0-9]{2}$'))))
        OR (product_code = 'EQUB' AND member_capacity_added = 0 AND capacity_period_key IS NULL)
      ))
  );

COMMIT;
