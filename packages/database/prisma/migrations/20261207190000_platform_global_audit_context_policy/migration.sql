BEGIN;

-- Platform Admin authorization is enforced by requirePlatformAdmin in the API.
-- At the database boundary, permit its global audit rows only from a
-- tenant-free context and require an identified actor. Tenant-scoped audit
-- inserts remain governed by tenant_isolation.
DROP POLICY IF EXISTS audit_platform_global_insert ON audit.audit_event;
CREATE POLICY audit_platform_global_insert ON audit.audit_event
  FOR INSERT TO PUBLIC
  WITH CHECK (
    tenant_id IS NULL
    AND domain = 'PLATFORM'
    AND actor_user_id IS NOT NULL
    AND app.current_tenant_id() IS NULL
  );

COMMIT;
