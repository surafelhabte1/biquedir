BEGIN;

-- Existing platform-created EDIR workspaces may still be in SETUP. Give each
-- one the standard registration rules unless it already has an effective
-- active version, then activate it. The same rules are now created at EDIR
-- creation time by the application.
WITH setup_workspaces AS (
  SELECT
    workspace.tenant_id,
    workspace.edir_workspace_id,
    COALESCE(MAX(rule.version_no), 0) + 1 AS next_version
  FROM edir.workspace AS workspace
  LEFT JOIN edir.rule_version AS rule
    ON rule.tenant_id = workspace.tenant_id
   AND rule.edir_workspace_id = workspace.edir_workspace_id
  WHERE workspace.status = 'SETUP'
    AND NOT EXISTS (
      SELECT 1
      FROM edir.rule_version AS effective_rule
      WHERE effective_rule.tenant_id = workspace.tenant_id
        AND effective_rule.edir_workspace_id = workspace.edir_workspace_id
        AND effective_rule.status = 'ACTIVE'
        AND effective_rule.effective_from <= now()
        AND (effective_rule.effective_to IS NULL OR effective_rule.effective_to > now())
    )
  GROUP BY workspace.tenant_id, workspace.edir_workspace_id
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
  tenant_id,
  edir_workspace_id,
  next_version,
  date_trunc('day', timezone('UTC', now())) AT TIME ZONE 'UTC',
  'ACTIVE',
  '{"membership":{"initialStatus":"ACTIVE","memberNumberAssignment":"SYSTEM_SEQUENTIAL","memberNumberUniqueness":"WORKSPACE","joiningDateRequired":true}}'::jsonb
FROM setup_workspaces;

UPDATE edir.workspace AS workspace
SET status = 'ACTIVE', updated_at = now()
WHERE workspace.status = 'SETUP'
  AND EXISTS (
    SELECT 1
    FROM edir.rule_version AS rule
    WHERE rule.tenant_id = workspace.tenant_id
      AND rule.edir_workspace_id = workspace.edir_workspace_id
      AND rule.status = 'ACTIVE'
      AND rule.effective_from <= now()
      AND (rule.effective_to IS NULL OR rule.effective_to > now())
  );

UPDATE equb.workspace
SET status = 'ACTIVE', updated_at = now()
WHERE status = 'SETUP';

COMMIT;
