BEGIN;

CREATE TABLE app.system_maintenance (
  singleton_key varchar(20) PRIMARY KEY DEFAULT 'GLOBAL' CHECK (singleton_key = 'GLOBAL'),
  enabled boolean NOT NULL DEFAULT false,
  scheduled_at timestamptz,
  enabled_at timestamptz,
  duration_minutes integer CHECK (duration_minutes IS NULL OR duration_minutes BETWEEN 1 AND 525600),
  reason varchar(500),
  channels text[] NOT NULL DEFAULT ARRAY[]::text[],
  enabled_by_user_id uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT system_maintenance_state_check CHECK (
    (enabled = true AND enabled_at IS NOT NULL AND duration_minutes IS NOT NULL AND scheduled_at IS NULL)
    OR (enabled = false AND enabled_at IS NULL
      AND ((scheduled_at IS NULL AND duration_minutes IS NULL)
        OR (scheduled_at IS NOT NULL AND duration_minutes IS NOT NULL)))
  ),
  CONSTRAINT system_maintenance_channels_check CHECK (channels <@ ARRAY['IN_APP', 'SMS']::text[])
);

INSERT INTO app.system_maintenance (singleton_key) VALUES ('GLOBAL');

ALTER TABLE app.system_maintenance ENABLE ROW LEVEL SECURITY;
CREATE POLICY system_maintenance_public_read ON app.system_maintenance
  FOR SELECT TO PUBLIC USING (true);
CREATE POLICY system_maintenance_platform_write ON app.system_maintenance
  FOR ALL TO PUBLIC
  USING (app.current_platform_user_id() IS NOT NULL)
  WITH CHECK (app.current_platform_user_id() IS NOT NULL);

GRANT SELECT, INSERT, UPDATE ON app.system_maintenance TO biquedir_app;

CREATE OR REPLACE FUNCTION app.activate_scheduled_maintenance()
RETURNS TABLE (activated boolean, enabled_by_user_id uuid, reason text, channels text[])
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO pg_catalog, app
AS $function$
DECLARE
  activated_row app.system_maintenance%ROWTYPE;
BEGIN
  UPDATE app.system_maintenance AS maintenance
     SET enabled = true,
         enabled_at = now(),
         scheduled_at = NULL,
         updated_at = now()
   WHERE maintenance.singleton_key = 'GLOBAL'
     AND maintenance.enabled = false
     AND maintenance.scheduled_at IS NOT NULL
     AND maintenance.scheduled_at <= now()
  RETURNING maintenance.* INTO activated_row;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, NULL::uuid, NULL::text, ARRAY[]::text[];
    RETURN;
  END IF;

  INSERT INTO audit.audit_event (
    tenant_id, actor_user_id, effective_actor_user_id, domain, resource_type,
    action, correlation_id, context_json
  ) VALUES (
    NULL, NULL, NULL, 'PLATFORM', 'PLATFORM_MAINTENANCE',
    'PLATFORM_MAINTENANCE_AUTO_STARTED', gen_random_uuid(),
    jsonb_build_object('source', 'maintenance-scheduler', 'reason', activated_row.reason,
      'channels', activated_row.channels)
  );

  RETURN QUERY SELECT true, activated_row.enabled_by_user_id, activated_row.reason::text, activated_row.channels;
END;
$function$;

REVOKE ALL ON FUNCTION app.activate_scheduled_maintenance() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.activate_scheduled_maintenance() TO biquedir_app;

-- Scheduled activation is a system action, not an unauthenticated user write.
DROP POLICY IF EXISTS audit_platform_global_insert ON audit.audit_event;
CREATE POLICY audit_platform_global_insert ON audit.audit_event
  FOR INSERT TO PUBLIC
  WITH CHECK (
    tenant_id IS NULL
    AND domain = 'PLATFORM'
    AND app.current_tenant_id() IS NULL
    AND (
      (app.current_platform_user_id() IS NOT NULL
        AND actor_user_id = app.current_platform_user_id()
        AND effective_actor_user_id = app.current_platform_user_id())
      OR
      (app.current_platform_user_id() IS NULL
        AND actor_user_id IS NULL
        AND effective_actor_user_id IS NULL
        AND action = 'PLATFORM_MAINTENANCE_AUTO_STARTED'
        AND context_json ->> 'source' = 'maintenance-scheduler')
    )
  );

COMMIT;
