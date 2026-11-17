BEGIN;

-- Existing requests may contain historical payment method names. Keep those
-- values intact; enforce the current form values on all new or updated rows.
ALTER TABLE edir.contribution_payment_request
  DROP CONSTRAINT IF EXISTS contribution_payment_request_payment_method_check;

ALTER TABLE edir.contribution_payment_request
  ADD CONSTRAINT contribution_payment_request_payment_method_check
  CHECK (payment_method IN ('CASH', 'MOBILE_TRANSFER', 'BRANCH_TRANSFER')) NOT VALID;

COMMIT;
