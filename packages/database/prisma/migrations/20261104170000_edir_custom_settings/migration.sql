CREATE TABLE edir.custom_setting (
  setting_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  edir_workspace_id uuid NOT NULL,
  name varchar(160) NOT NULL,
  description varchar(1000),
  value varchar(5000) NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  created_by_user_id uuid NOT NULL,
  updated_by_user_id uuid NOT NULL,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT uq_edir_custom_setting_name UNIQUE (tenant_id, edir_workspace_id, name),
  CONSTRAINT uq_edir_custom_setting_identity UNIQUE (tenant_id, edir_workspace_id, setting_id),
  CONSTRAINT fk_edir_custom_setting_workspace FOREIGN KEY (tenant_id, edir_workspace_id)
    REFERENCES edir.workspace (tenant_id, edir_workspace_id) ON DELETE CASCADE
);
CREATE INDEX ix_edir_custom_setting_workspace
  ON edir.custom_setting (tenant_id, edir_workspace_id, updated_at DESC);