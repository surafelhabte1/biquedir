BEGIN;

-- A penalty is settled in full or not at all, so PARTIALLY_PAID was a state the
-- application can never produce. Dropping it from the constraint keeps the schema
-- honest about which states are reachable.
UPDATE equb.saving_penalty SET status = 'OUTSTANDING' WHERE status = 'PARTIALLY_PAID';

ALTER TABLE equb.saving_penalty DROP CONSTRAINT IF EXISTS ck_equb_saving_penalty_status;
ALTER TABLE equb.saving_penalty
  ADD CONSTRAINT ck_equb_saving_penalty_status
  CHECK (status IN ('OUTSTANDING', 'PAID', 'WAIVED'));

COMMIT;
