BEGIN;

-- Pending registration requests can be removed by platform administrators.
-- Keep the privilege limited to this platform queue table; tenant-owned data
-- remains protected by the existing row-level security policies.
GRANT DELETE ON TABLE platform.registration_request TO biquedir_app;

COMMIT;
