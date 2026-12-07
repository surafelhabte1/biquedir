BEGIN;

-- Keep platform-global audit inserts tied to the active platform identity.
-- Apply the policy to any runtime database role with INSERT privilege; the
-- actor identity check remains mandatory and tenant-scoped audit policy stays intact.
DROP POLICY IF EXISTS audit_platform_global_insert ON audit.audit_event;
CREATE POLICY audit_platform_global_insert ON audit.audit_event
  FOR INSERT TO PUBLIC
  WITH CHECK (
    tenant_id IS NULL
    AND domain = 'PLATFORM'
    AND actor_user_id = app.current_platform_user_id()
  );

COMMIT;
