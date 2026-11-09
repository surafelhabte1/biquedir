ALTER TABLE edir.custom_setting
  ALTER COLUMN sequence_no TYPE varchar(32)
  USING sequence_no::text;
