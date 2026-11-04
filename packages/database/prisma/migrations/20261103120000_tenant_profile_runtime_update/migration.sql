BEGIN;

-- Tenant names/descriptions are editable by the API only inside the active
-- tenant context. Keep unrestricted reads for workspace resolution.
ALTER TABLE platform.tenant ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_runtime_discovery ON platform.tenant
  FOR SELECT TO biquedir_app
  USING (app.current_tenant_id() IS NULL OR tenant_id = app.current_tenant_id());
CREATE POLICY tenant_runtime_profile_update ON platform.tenant
  FOR UPDATE TO biquedir_app
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

GRANT UPDATE (name, description, updated_at) ON TABLE platform.tenant TO biquedir_app;

COMMIT;
