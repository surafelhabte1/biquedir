BEGIN;

-- Organization names and administrator phone numbers are contact/display
-- fields, not globally unique identities. Remove the reservation triggers and
-- registries that previously enforced uniqueness across workspaces and
-- registration requests.
DROP TRIGGER IF EXISTS trg_edir_registration_identity ON platform.registration_request;
DROP TRIGGER IF EXISTS trg_edir_workspace_identity ON edir.workspace;
DROP TRIGGER IF EXISTS trg_equb_registration_identity ON platform.registration_request;
DROP TRIGGER IF EXISTS trg_equb_workspace_identity ON equb.workspace;

DROP FUNCTION IF EXISTS platform.sync_edir_registration_identity();
DROP FUNCTION IF EXISTS platform.sync_edir_workspace_identity();
DROP FUNCTION IF EXISTS platform.sync_equb_registration_identity();
DROP FUNCTION IF EXISTS platform.sync_equb_workspace_identity();

DROP TABLE IF EXISTS platform.edir_identity;
DROP TABLE IF EXISTS platform.equb_identity;

DROP FUNCTION IF EXISTS platform.normalize_edir_phone(text);
DROP FUNCTION IF EXISTS platform.normalize_equb_phone(text);

COMMIT;
