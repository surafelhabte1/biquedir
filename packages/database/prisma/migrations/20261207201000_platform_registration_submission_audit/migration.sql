BEGIN;

-- Public registration is a platform-queue activity but has no authenticated
-- actor. Permit only this narrowly tagged event without an actor; all other
-- platform-global audit inserts still require one.
DROP POLICY IF EXISTS audit_platform_global_insert ON audit.audit_event;
CREATE POLICY audit_platform_global_insert ON audit.audit_event
  FOR INSERT TO PUBLIC
  WITH CHECK (
    tenant_id IS NULL
    AND domain = 'PLATFORM'
    AND app.current_tenant_id() IS NULL
    AND (
      actor_user_id IS NOT NULL
      OR (
        actor_user_id IS NULL
        AND effective_actor_user_id IS NULL
        AND action = 'REGISTRATION_REQUEST_SUBMITTED'
        AND context_json ->> 'source' = 'public-registration'
      )
    )
  );

COMMIT;
