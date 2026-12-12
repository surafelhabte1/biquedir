BEGIN;

CREATE TABLE platform.mobile_push_token (
  push_token_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES platform.user_account(user_id) ON DELETE CASCADE,
  expo_push_token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);

CREATE INDEX ix_platform_mobile_push_token_user
  ON platform.mobile_push_token (user_id, is_active);

ALTER TABLE platform.mobile_push_token ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.mobile_push_token FORCE ROW LEVEL SECURITY;
CREATE POLICY mobile_push_token_owner_or_dispatch ON platform.mobile_push_token
  FOR ALL TO biquedir_app
  USING (
    user_id = app.current_platform_user_id()
    OR current_setting('app.push_dispatch', true) = 'true'
  )
  WITH CHECK (
    user_id = app.current_platform_user_id()
    OR current_setting('app.push_dispatch', true) = 'true'
  );
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE platform.mobile_push_token TO biquedir_app;

ALTER TABLE comms.in_app_notification
  ADD COLUMN push_status text NOT NULL DEFAULT 'SKIPPED',
  ADD COLUMN push_attempted_at timestamptz(6),
  ADD COLUMN push_error text,
  ADD CONSTRAINT ck_comms_in_app_notification_push_status
    CHECK (push_status IN ('QUEUED', 'SENDING', 'SENT', 'FAILED', 'SKIPPED'));
ALTER TABLE comms.in_app_notification
  ALTER COLUMN push_status SET DEFAULT 'QUEUED';
CREATE INDEX ix_comms_in_app_notification_push_queue
  ON comms.in_app_notification (created_at, notification_id)
  WHERE push_status IN ('QUEUED', 'SENDING');

ALTER TABLE platform.admin_notification
  ADD COLUMN push_status text NOT NULL DEFAULT 'SKIPPED',
  ADD COLUMN push_attempted_at timestamptz(6),
  ADD COLUMN push_error text,
  ADD CONSTRAINT ck_platform_admin_notification_push_status
    CHECK (push_status IN ('QUEUED', 'SENDING', 'SENT', 'FAILED', 'SKIPPED'));
ALTER TABLE platform.admin_notification
  ALTER COLUMN push_status SET DEFAULT 'QUEUED';
CREATE INDEX ix_platform_admin_notification_push_queue
  ON platform.admin_notification (created_at, notification_id)
  WHERE push_status IN ('QUEUED', 'SENDING');

COMMIT;
