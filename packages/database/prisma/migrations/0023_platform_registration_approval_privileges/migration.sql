BEGIN;

-- Platform-authenticated approval provisions a new tenant and its first role.
-- Tenant-owned rows remain constrained by the existing tenant RLS policies.
GRANT INSERT ON TABLE platform.tenant TO biquedir_app;
GRANT INSERT ON TABLE platform.role_permission TO biquedir_app;
GRANT UPDATE ON TABLE platform.registration_request TO biquedir_app;

COMMIT;
