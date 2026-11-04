BEGIN;

ALTER TABLE edir.relationship_history
  DROP CONSTRAINT IF EXISTS relationship_history_status_check,
  DROP CONSTRAINT IF EXISTS relationship_history_check;

ALTER TABLE edir.relationship_history
  ADD CONSTRAINT ck_relationship_history_state_dates CHECK (
    (status IN ('ACTIVE', 'SUSPENDED') AND effective_to IS NULL)
    OR (status = 'ENDED' AND effective_to IS NOT NULL AND effective_to >= effective_from)
  );

COMMIT;
