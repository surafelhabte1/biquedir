BEGIN;

CREATE OR REPLACE FUNCTION comms.notify_push_dispatch()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_catalog.pg_notify('biquedir_push_dispatch', NEW.tenant_id::text);
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_in_app_notification_push_dispatch
AFTER INSERT ON comms.in_app_notification
FOR EACH ROW
EXECUTE FUNCTION comms.notify_push_dispatch();

CREATE OR REPLACE FUNCTION platform.notify_push_dispatch()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  PERFORM pg_catalog.pg_notify('biquedir_push_dispatch', 'platform');
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_admin_notification_push_dispatch
AFTER INSERT ON platform.admin_notification
FOR EACH ROW
EXECUTE FUNCTION platform.notify_push_dispatch();

COMMIT;
