BEGIN;

-- Platform audit reads run only after API authorization and set the resolved
-- platform user on the transaction. Permit that context to read platform
-- activity while keeping tenant-scoped audit rows hidden unless explicitly
-- marked as platform-performed activity.
CREATE POLICY audit_platform_activity_read ON audit.audit_event
  FOR SELECT TO PUBLIC
  USING (
    app.current_platform_user_id() IS NOT NULL
    AND (
      domain = 'PLATFORM'
      OR context_json ->> 'source' = 'platform-admin'
      OR context_json ->> 'performedByRole' ILIKE '%Platform%'
    )
  );

COMMIT;
