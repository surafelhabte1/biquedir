BEGIN;

CREATE TABLE edir.custom_setting_version (
  version_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  edir_workspace_id uuid NOT NULL,
  setting_id uuid NOT NULL,
  version_no integer NOT NULL CHECK (version_no > 0),
  sequence_no varchar(32) NOT NULL,
  name varchar(160) NOT NULL,
  description varchar(1000),
  value varchar(5000) NOT NULL,
  changed_by_user_id uuid NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_edir_custom_setting_version UNIQUE (tenant_id, edir_workspace_id, setting_id, version_no),
  CONSTRAINT fk_edir_custom_setting_version_setting FOREIGN KEY (tenant_id, edir_workspace_id, setting_id)
    REFERENCES edir.custom_setting (tenant_id, edir_workspace_id, setting_id) ON DELETE CASCADE
);

-- Preserve the current value of all existing rules as their starting
-- available history entry; revisions before this migration were not archived.
INSERT INTO edir.custom_setting_version (
  tenant_id, edir_workspace_id, setting_id, version_no, sequence_no, name,
  description, value, changed_by_user_id, created_at
)
SELECT tenant_id, edir_workspace_id, setting_id, revision, sequence_no, name,
  description, value, updated_by_user_id, updated_at
FROM edir.custom_setting;

CREATE INDEX ix_edir_custom_setting_version_history
  ON edir.custom_setting_version (tenant_id, edir_workspace_id, setting_id, created_at DESC);

ALTER TABLE edir.custom_setting_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.custom_setting_version FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.custom_setting_version
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT ON TABLE edir.custom_setting_version TO biquedir_app;

COMMIT;
