BEGIN;

ALTER TABLE edir.custom_setting
  DROP CONSTRAINT IF EXISTS uq_edir_custom_setting_name,
  DROP CONSTRAINT IF EXISTS uq_edir_custom_setting_sequence;

COMMIT;
