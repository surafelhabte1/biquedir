BEGIN;
ALTER TABLE platform.subscription_installment
  DROP CONSTRAINT IF EXISTS ck_platform_subscription_installment_paid,
  DROP CONSTRAINT IF EXISTS subscription_installment_status_check;
ALTER TABLE platform.subscription_installment
  ADD CONSTRAINT ck_platform_subscription_installment_status CHECK (status IN ('SCHEDULED','DUE','SUBMITTED','REJECTED','PAID')),
  ADD CONSTRAINT ck_platform_subscription_installment_paid CHECK (
    (status = 'PAID' AND paid_at IS NOT NULL AND paid_by_user_id IS NOT NULL)
    OR (status <> 'PAID' AND paid_at IS NULL AND paid_by_user_id IS NULL)
  ),
  ADD COLUMN payment_method varchar(40),
  ADD COLUMN payment_date timestamptz(6),
  ADD COLUMN evidence_file_id uuid REFERENCES records.file_object(file_id),
  ADD COLUMN submitted_at timestamptz(6),
  ADD COLUMN submitted_by_user_id uuid REFERENCES platform.user_account(user_id),
  ADD COLUMN reviewed_at timestamptz(6),
  ADD COLUMN reviewed_by_user_id uuid REFERENCES platform.user_account(user_id),
  ADD COLUMN review_note varchar(500);
ALTER TABLE platform.subscription_installment
  ADD CONSTRAINT ck_platform_subscription_installment_submission CHECK (
    status NOT IN ('SUBMITTED','REJECTED') OR (submitted_at IS NOT NULL AND submitted_by_user_id IS NOT NULL)
  );
COMMIT;
