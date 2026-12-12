BEGIN;

CREATE TABLE app.platform_backup_history (
  backup_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_type varchar(20) NOT NULL CHECK (backup_type IN ('FULL', 'DIFFERENTIAL', 'INCREMENTAL')),
  trigger_type varchar(20) NOT NULL CHECK (trigger_type IN ('MANUAL', 'SCHEDULED')),
  status varchar(20) NOT NULL CHECK (status IN ('IN_PROGRESS', 'COMPLETED', 'FAILED')),
  stanza varchar(100) NOT NULL,
  backup_label varchar(255),
  backup_size bigint CHECK (backup_size IS NULL OR backup_size >= 0),
  database_size bigint CHECK (database_size IS NULL OR database_size >= 0),
  started_at timestamptz(6) NOT NULL DEFAULT now(),
  completed_at timestamptz(6),
  duration_ms integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  created_by uuid,
  note varchar(500),
  error_message varchar(2000)
);

CREATE TABLE app.platform_restore_history (
  restore_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_timestamp timestamptz(6) NOT NULL,
  status varchar(24) NOT NULL CHECK (status IN ('STAGING', 'AWAITING_APPROVAL', 'APPROVED', 'APPLYING', 'REJECTED', 'COMPLETED', 'FAILED')),
  snapshot_path varchar(500),
  requested_by uuid NOT NULL,
  approved_by uuid,
  reason varchar(500) NOT NULL,
  rejected_reason varchar(500),
  started_at timestamptz(6) NOT NULL DEFAULT now(),
  approved_at timestamptz(6),
  completed_at timestamptz(6),
  diff_report jsonb,
  error_message varchar(2000),
  CONSTRAINT platform_restore_separate_approver CHECK (approved_by IS NULL OR approved_by <> requested_by)
);

CREATE TABLE app.platform_backup_settings (
  singleton_key varchar(20) PRIMARY KEY DEFAULT 'GLOBAL' CHECK (singleton_key = 'GLOBAL'),
  enabled boolean NOT NULL DEFAULT false,
  schedule_hour_utc integer NOT NULL DEFAULT 2 CHECK (schedule_hour_utc BETWEEN 0 AND 23),
  full_day_of_week integer NOT NULL DEFAULT 0 CHECK (full_day_of_week BETWEEN 0 AND 6),
  retention_days integer NOT NULL DEFAULT 30 CHECK (retention_days BETWEEN 1 AND 3650),
  auto_purge boolean NOT NULL DEFAULT true,
  last_scheduled_at timestamptz(6),
  lock_until timestamptz(6),
  updated_by uuid,
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);
INSERT INTO app.platform_backup_settings(singleton_key) VALUES ('GLOBAL');

CREATE INDEX ix_platform_backup_history_started ON app.platform_backup_history(started_at DESC);
CREATE INDEX ix_platform_backup_history_status ON app.platform_backup_history(status, started_at DESC);
CREATE INDEX ix_platform_restore_history_started ON app.platform_restore_history(started_at DESC);
CREATE INDEX ix_platform_restore_history_status ON app.platform_restore_history(status);

ALTER TABLE app.platform_backup_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.platform_backup_history FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_backup_history_access ON app.platform_backup_history
  FOR ALL TO biquedir_app
  USING (app.current_platform_user_id() IS NOT NULL)
  WITH CHECK (app.current_platform_user_id() IS NOT NULL);

ALTER TABLE app.platform_restore_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.platform_restore_history FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_restore_history_access ON app.platform_restore_history
  FOR ALL TO biquedir_app
  USING (app.current_platform_user_id() IS NOT NULL)
  WITH CHECK (app.current_platform_user_id() IS NOT NULL);

GRANT SELECT, INSERT, UPDATE, DELETE ON app.platform_backup_history, app.platform_restore_history TO biquedir_app;

ALTER TABLE app.platform_backup_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.platform_backup_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_backup_settings_access ON app.platform_backup_settings
  FOR ALL TO biquedir_app
  USING (app.current_platform_user_id() IS NOT NULL)
  WITH CHECK (app.current_platform_user_id() IS NOT NULL);
GRANT SELECT, INSERT, UPDATE ON app.platform_backup_settings TO biquedir_app;

CREATE FUNCTION app.claim_platform_backup_schedule()
RETURNS TABLE(updated_by uuid, retention_days integer, auto_purge boolean, full_day_of_week integer)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, app
AS $function$
  UPDATE app.platform_backup_settings AS settings
     SET last_scheduled_at = now(), lock_until = now() + interval '8 hours'
   WHERE settings.singleton_key = 'GLOBAL'
     AND settings.enabled = true
     AND settings.updated_by IS NOT NULL
     AND settings.schedule_hour_utc = extract(hour FROM now() AT TIME ZONE 'UTC')::integer
     AND (settings.last_scheduled_at IS NULL OR (settings.last_scheduled_at AT TIME ZONE 'UTC')::date < (now() AT TIME ZONE 'UTC')::date)
     AND (settings.lock_until IS NULL OR settings.lock_until <= now())
  RETURNING settings.updated_by, settings.retention_days, settings.auto_purge, settings.full_day_of_week;
$function$;
REVOKE ALL ON FUNCTION app.claim_platform_backup_schedule() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app.claim_platform_backup_schedule() TO biquedir_app;

COMMIT;
