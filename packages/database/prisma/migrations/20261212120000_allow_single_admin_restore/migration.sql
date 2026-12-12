BEGIN;

ALTER TABLE app.platform_restore_history
  DROP CONSTRAINT IF EXISTS platform_restore_separate_approver;

COMMIT;
