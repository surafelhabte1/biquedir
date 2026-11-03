BEGIN;

CREATE TABLE platform.tenant_settings (
  tenant_id uuid PRIMARY KEY
    REFERENCES platform.tenant(tenant_id) ON DELETE CASCADE,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_tenant_settings_object CHECK (jsonb_typeof(settings) = 'object')
);

ALTER TABLE platform.tenant_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.tenant_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON platform.tenant_settings
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE platform.tenant_settings TO biquedir_app;

COMMIT;
