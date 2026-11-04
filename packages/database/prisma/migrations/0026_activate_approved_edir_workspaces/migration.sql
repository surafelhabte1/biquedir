BEGIN;

-- Approved EDIR registrations receive the standard initial membership rules
-- so they can use membership operations immediately after approval.
WITH approved_edir_tenants AS (
  SELECT tenant.tenant_id
  FROM platform.registration_request AS request
  JOIN platform.tenant AS tenant
    ON request.review_notes = 'Approved as ' || tenant.tenant_code || '.'
  WHERE request.product_code = 'EDIR'
    AND request.status = 'APPROVED'
)
INSERT INTO edir.rule_version (
  tenant_id,
  edir_workspace_id,
  version_no,
  effective_from,
  status,
  rule_payload
)
SELECT
  workspace.tenant_id,
  workspace.edir_workspace_id,
  1,
  now(),
  'ACTIVE',
  '{"membership":{"initialStatus":"ACTIVE","memberNumberAssignment":"SYSTEM_SEQUENTIAL","memberNumberUniqueness":"WORKSPACE","joiningDateRequired":true}}'::jsonb
FROM edir.workspace AS workspace
JOIN approved_edir_tenants AS approved ON approved.tenant_id = workspace.tenant_id
WHERE workspace.status = 'SETUP'
  AND NOT EXISTS (
    SELECT 1
    FROM edir.rule_version AS rule
    WHERE rule.tenant_id = workspace.tenant_id
      AND rule.edir_workspace_id = workspace.edir_workspace_id
  );

WITH approved_edir_tenants AS (
  SELECT tenant.tenant_id
  FROM platform.registration_request AS request
  JOIN platform.tenant AS tenant
    ON request.review_notes = 'Approved as ' || tenant.tenant_code || '.'
  WHERE request.product_code = 'EDIR'
    AND request.status = 'APPROVED'
)
UPDATE edir.workspace AS workspace
SET status = 'ACTIVE', updated_at = now()
FROM approved_edir_tenants AS approved
WHERE approved.tenant_id = workspace.tenant_id
  AND workspace.status = 'SETUP'
  AND EXISTS (
    SELECT 1
    FROM edir.rule_version AS rule
    WHERE rule.tenant_id = workspace.tenant_id
      AND rule.edir_workspace_id = workspace.edir_workspace_id
      AND rule.status = 'ACTIVE'
  );

COMMIT;
