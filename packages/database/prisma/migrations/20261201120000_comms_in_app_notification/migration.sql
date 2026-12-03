BEGIN;

-- In-app notifications: one row per intended recipient of an EDIR announcement
-- (Tirumba, contribution reminder, meeting scheduled). Unlike SMS, it is free and
-- does not need a phone number or SMS allowance, so every intended recipient gets one.
CREATE TABLE comms.in_app_notification (
  notification_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  communication_event_id uuid REFERENCES comms.communication_event(communication_event_id),
  source_domain text NOT NULL,
  workspace_id uuid,
  event_type text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  read_at timestamptz(6)
);

CREATE INDEX ix_comms_in_app_notification_user
  ON comms.in_app_notification (tenant_id, user_id, created_at DESC);
CREATE INDEX ix_comms_in_app_notification_unread
  ON comms.in_app_notification (tenant_id, user_id) WHERE read_at IS NULL;

ALTER TABLE comms.in_app_notification ENABLE ROW LEVEL SECURITY;
ALTER TABLE comms.in_app_notification FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON comms.in_app_notification
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE comms.in_app_notification TO biquedir_app;

COMMIT;
