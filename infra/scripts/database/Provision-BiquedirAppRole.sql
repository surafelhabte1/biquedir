-- BIQUEDIR restricted application runtime role privileges
--
-- Preconditions:
--   1. PostgreSQL role biquedir_app already exists.
--   2. Execute against the target BIQUEDIR database as an administrative role.
--
-- Responsibility:
--   Grants only the database/schema/object privileges required by the
--   restricted application runtime role.
--
-- Not responsible for:
--   - creating the application role
--   - schema migrations
--   - RLS policy creation
--   - tenant authorization

DO $biquedir$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_roles
        WHERE rolname = 'biquedir_app'
    ) THEN
        RAISE EXCEPTION 'Required PostgreSQL role biquedir_app does not exist';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM pg_roles
        WHERE rolname = 'biquedir_app'
          AND (
              rolsuper
              OR rolcreaterole
              OR rolcreatedb
              OR rolinherit
              OR rolbypassrls
              OR NOT rolcanlogin
          )
    ) THEN
        RAISE EXCEPTION 'biquedir_app does not satisfy required restricted-role attributes';
    END IF;
END
$biquedir$;

GRANT CONNECT ON DATABASE :"DBNAME" TO biquedir_app;

GRANT USAGE ON SCHEMA
    platform,
    edir,
    equb,
    finance,
    comms,
    records,
    sync,
    audit,
    auth
TO biquedir_app;

GRANT SELECT, INSERT, UPDATE, DELETE
ON ALL TABLES IN SCHEMA
    platform,
    edir,
    equb,
    finance,
    comms,
    records,
    sync,
    audit,
    auth
TO biquedir_app;

GRANT USAGE, SELECT
ON ALL SEQUENCES IN SCHEMA
    platform,
    edir,
    equb,
    finance,
    comms,
    records,
    sync,
    audit,
    auth
TO biquedir_app;
