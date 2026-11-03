BEGIN;

-- The API connects as a restricted runtime role. Object privileges permit
-- queries to reach PostgreSQL; forced RLS continues to limit tenant-owned rows.
GRANT USAGE ON SCHEMA platform, edir, equb, finance, comms, records, sync, audit
  TO biquedir_app;

-- Global lookup data needed for authentication and workspace discovery.
GRANT SELECT ON TABLE platform.tenant, platform.user_account,
  platform.permission, platform.role_permission
  TO biquedir_app;
GRANT INSERT, UPDATE ON TABLE platform.user_account TO biquedir_app;

-- Permit application CRUD only on tenant-owned tables. The baseline enables
-- and forces RLS for these tables, which remains the row-level security boundary.
DO $$
DECLARE table_row record;
BEGIN
  FOR table_row IN
    SELECT namespace.nspname AS schema_name, relation.relname AS table_name
    FROM pg_class relation
    JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
    WHERE relation.relkind = 'r'
      AND namespace.nspname IN ('platform', 'edir', 'equb', 'finance', 'comms', 'records', 'sync', 'audit')
      AND NOT (namespace.nspname = 'platform' AND relation.relname = 'tenant')
      AND EXISTS (
        SELECT 1 FROM pg_attribute column_info
        WHERE column_info.attrelid = relation.oid
          AND column_info.attname = 'tenant_id'
          AND column_info.attnum > 0
          AND NOT column_info.attisdropped
      )
  LOOP
    EXECUTE format(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I.%I TO biquedir_app',
      table_row.schema_name, table_row.table_name
    );
  END LOOP;
END $$;

COMMIT;
