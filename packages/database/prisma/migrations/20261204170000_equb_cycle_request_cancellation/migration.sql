BEGIN;

ALTER TABLE equb.cycle_request
  DROP CONSTRAINT cycle_request_status_check;

ALTER TABLE equb.cycle_request
  ADD CONSTRAINT cycle_request_status_check
  CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'));

COMMIT;
