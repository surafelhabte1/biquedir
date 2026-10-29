BEGIN;
-- Keep the established tenant-policy catalog convention while retaining
-- SELECT-only isolation and the separate INSERT-only history policy.
ALTER POLICY family_history_read ON edir.relationship_history RENAME TO tenant_isolation;
COMMIT;
