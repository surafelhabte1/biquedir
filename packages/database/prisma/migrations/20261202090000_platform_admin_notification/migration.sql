BEGIN;

-- In-app notifications for platform administrators. Platform admins do not belong to an
-- organization, so these rows are platform-wide (no tenant row-level security); the API
-- only ever reads or updates the signed-in administrator's own rows.
CREATE TABLE platform.admin_notification (
  notification_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  event_type text NOT NULL,
  product text,
  tenant_id uuid REFERENCES platform.tenant(tenant_id),
  workspace_id uuid,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Repeating events (daily subscription checks, monthly SMS usage) are sent once per key.
  dedupe_key text,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  read_at timestamptz(6)
);

CREATE INDEX ix_platform_admin_notification_user
  ON platform.admin_notification (user_id, created_at DESC);
CREATE INDEX ix_platform_admin_notification_unread
  ON platform.admin_notification (user_id) WHERE read_at IS NULL;
CREATE UNIQUE INDEX uq_platform_admin_notification_dedupe
  ON platform.admin_notification (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

GRANT SELECT, INSERT, UPDATE ON TABLE platform.admin_notification TO biquedir_app;

-- Active platform administrators (effective global role with PLATFORM_ACCESS). Role
-- assignments are row-protected per user, so this returns only the ids needed to
-- address notifications.
CREATE OR REPLACE FUNCTION platform.platform_admin_user_ids()
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO pg_catalog, platform
AS $$
  SELECT DISTINCT ra.user_id
    FROM platform.role_assignment ra
    JOIN platform.role r ON r.role_id = ra.role_id AND r.status = 'ACTIVE'
    JOIN platform.role_permission rp ON rp.role_id = r.role_id
    JOIN platform.permission p ON p.permission_id = rp.permission_id AND p.permission_code = 'PLATFORM_ACCESS'
    JOIN platform.user_account ua ON ua.user_id = ra.user_id AND ua.account_status = 'ACTIVE'
   WHERE ra.tenant_id IS NULL
     AND ra.tenant_access_id IS NULL
     AND ra.effective_from <= now()
     AND (ra.effective_to IS NULL OR ra.effective_to > now())
$$;

REVOKE ALL ON FUNCTION platform.platform_admin_user_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.platform_admin_user_ids() TO biquedir_app;

COMMIT;
