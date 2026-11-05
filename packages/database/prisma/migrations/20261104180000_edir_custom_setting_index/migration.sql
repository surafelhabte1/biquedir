ALTER TABLE edir.custom_setting ADD COLUMN sequence_no integer;
WITH numbered AS (
  SELECT setting_id, row_number() OVER (
    PARTITION BY tenant_id, edir_workspace_id ORDER BY created_at, setting_id
  )::integer AS sequence_no
  FROM edir.custom_setting
)
UPDATE edir.custom_setting AS setting
SET sequence_no = numbered.sequence_no
FROM numbered
WHERE setting.setting_id = numbered.setting_id;
ALTER TABLE edir.custom_setting ALTER COLUMN sequence_no SET NOT NULL;
ALTER TABLE edir.custom_setting
  ADD CONSTRAINT uq_edir_custom_setting_sequence UNIQUE (tenant_id, edir_workspace_id, sequence_no);