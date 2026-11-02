BEGIN;

-- Better Auth runs through the restricted application connection. The auth
-- tables are global identity infrastructure, not tenant-scoped business data.
GRANT USAGE ON SCHEMA auth TO biquedir_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA auth TO biquedir_app;

COMMIT;
