BEGIN;

-- Joining dates are calendar dates. Initial rule versions created at the
-- approval/activation timestamp must be effective for the whole UTC day.
UPDATE edir.rule_version
SET effective_from = date_trunc('day', effective_from AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
WHERE version_no = 1
  AND status = 'ACTIVE'
  AND rule_payload = '{"membership":{"initialStatus":"ACTIVE","memberNumberAssignment":"SYSTEM_SEQUENTIAL","memberNumberUniqueness":"WORKSPACE","joiningDateRequired":true}}'::jsonb
  AND effective_from <> date_trunc('day', effective_from AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';

COMMIT;
