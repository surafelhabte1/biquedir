BEGIN;

ALTER TABLE edir.contribution_schedule
  DROP CONSTRAINT IF EXISTS contribution_schedule_interval_check,
  ADD COLUMN custom_interval_days integer,
  ADD CONSTRAINT ck_edir_contribution_schedule_interval
    CHECK (interval IN ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY', 'CUSTOM')),
  ADD CONSTRAINT ck_edir_contribution_schedule_custom_interval_days
    CHECK (
      (interval = 'CUSTOM' AND custom_interval_days BETWEEN 1 AND 3650)
      OR (interval <> 'CUSTOM' AND custom_interval_days IS NULL)
    );

COMMIT;
