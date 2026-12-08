BEGIN;

-- Authenticated platform-admin writes must carry the server-resolved platform
-- user ID in transaction-local context and match both audit actor fields.
DROP POLICY IF EXISTS audit_platform_global_insert ON audit.audit_event;
DROP POLICY IF EXISTS audit_public_registration_insert ON audit.audit_event;

CREATE POLICY audit_platform_global_insert ON audit.audit_event
  FOR INSERT TO PUBLIC
  WITH CHECK (
    tenant_id IS NULL
    AND domain = 'PLATFORM'
    AND app.current_tenant_id() IS NULL
    AND app.current_platform_user_id() IS NOT NULL
    AND actor_user_id = app.current_platform_user_id()
    AND effective_actor_user_id = app.current_platform_user_id()
  );

-- Public registration has no authenticated actor. Restrict the actorless path
-- to this single event and its explicit source marker.
CREATE POLICY audit_public_registration_insert ON audit.audit_event
  FOR INSERT TO PUBLIC
  WITH CHECK (
    tenant_id IS NULL
    AND domain = 'PLATFORM'
    AND app.current_tenant_id() IS NULL
    AND actor_user_id IS NULL
    AND effective_actor_user_id IS NULL
    AND action = 'REGISTRATION_REQUEST_SUBMITTED'
    AND context_json ->> 'source' = 'public-registration'
  );

COMMIT;
