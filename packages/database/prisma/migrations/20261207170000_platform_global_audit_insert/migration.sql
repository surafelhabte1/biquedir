BEGIN;

-- Platform configuration changes are global audit events (tenant_id is NULL).
-- Require the authenticated platform user context for this narrow insert path.
CREATE POLICY audit_platform_global_insert ON audit.audit_event
  FOR INSERT TO biquedir_app
  WITH CHECK (
    tenant_id IS NULL
    AND domain = 'PLATFORM'
    AND actor_user_id = app.current_platform_user_id()
    AND effective_actor_user_id = app.current_platform_user_id()
  );

COMMIT;
