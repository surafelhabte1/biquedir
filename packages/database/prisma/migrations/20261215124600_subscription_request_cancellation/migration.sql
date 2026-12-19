BEGIN;

ALTER TABLE platform.subscription_plan_request
  DROP CONSTRAINT subscription_plan_request_status_check,
  ADD CONSTRAINT ck_subscription_plan_request_status
    CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'));

ALTER TABLE platform.subscription_plan_request
  DROP CONSTRAINT ck_subscription_plan_request_review,
  ADD CONSTRAINT ck_subscription_plan_request_review CHECK (
    (status = 'PENDING' AND reviewed_at IS NULL AND reviewed_by_user_id IS NULL AND assigned_subscription_id IS NULL)
    OR (status = 'APPROVED' AND reviewed_at IS NOT NULL AND reviewed_by_user_id IS NOT NULL AND assigned_subscription_id IS NOT NULL)
    OR (status = 'REJECTED' AND reviewed_at IS NOT NULL AND reviewed_by_user_id IS NOT NULL AND assigned_subscription_id IS NULL)
    OR (status = 'CANCELLED' AND reviewed_at IS NULL AND reviewed_by_user_id IS NULL AND assigned_subscription_id IS NULL)
  );

COMMIT;
