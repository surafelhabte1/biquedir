BEGIN;

-- Allow biquedir_app to insert new tenants during registration approval and workspace provisioning.
-- Enforces that newly inserted tenants either have no active tenant context or match the set tenant context.
DROP POLICY IF EXISTS tenant_runtime_insert ON platform.tenant;
CREATE POLICY tenant_runtime_insert ON platform.tenant
  FOR INSERT TO biquedir_app
  WITH CHECK (app.current_tenant_id() IS NULL OR tenant_id = app.current_tenant_id());

COMMIT;

