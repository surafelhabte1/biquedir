BEGIN;

-- Deleting a tenant's last workspace decommissions the tenant: the API runtime
-- sets platform.tenant.lifecycle_status inside the active tenant context. The
-- runtime role (biquedir_app) could already update name/description/updated_at
-- for profile edits, and the tenant_runtime_profile_update RLS policy already
-- authorizes updates to the own-tenant row. Only the column-level grant was
-- missing lifecycle_status, which caused "permission denied for table tenant"
-- (SQLSTATE 42501) on the decommission path. Row scope is unchanged.
GRANT UPDATE (lifecycle_status) ON TABLE platform.tenant TO biquedir_app;

COMMIT;
