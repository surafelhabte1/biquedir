BEGIN;

ALTER TABLE edir.household_head_succession
  ALTER COLUMN successor_phone DROP NOT NULL;

COMMIT;
