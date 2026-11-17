-- One-time backfill: give every existing EQUB workspace that has no cycle a READY
-- "Cycle 1", seeded from its own profile, so the single-cycle landing drops the
-- officer straight into Setup instead of the empty "Past cycles" page. New
-- workspaces are seeded automatically on creation, so this only touches old ones.
BEGIN;

WITH empty_ws AS (
  SELECT
    w.tenant_id,
    w.equb_workspace_id,
    CASE
      WHEN (w.profile_json->>'contributionAmount') ~ '^[0-9]+(\.[0-9]+)?$'
        AND (w.profile_json->>'contributionAmount')::numeric > 0
      THEN w.profile_json->>'contributionAmount'
      ELSE '1'
    END AS amount,
    CASE
      WHEN w.profile_json->>'frequencyCode' IN
        ('WEEKLY','BIWEEKLY','TRIWEEKLY','MONTHLY','BIMONTHLY','QUARTERLY')
      THEN w.profile_json->>'frequencyCode'
      ELSE 'MONTHLY'
    END AS freq
  FROM equb.workspace w
  LEFT JOIN equb.cycle cy ON cy.equb_workspace_id = w.equb_workspace_id
  WHERE w.status <> 'DECOMMISSIONED'
  GROUP BY w.tenant_id, w.equb_workspace_id, w.profile_json
  HAVING count(cy.equb_cycle_id) = 0
),
new_cycle AS (
  INSERT INTO equb.cycle (tenant_id, equb_workspace_id, name, lifecycle_status)
  SELECT tenant_id, equb_workspace_id, 'Cycle 1', 'READY' FROM empty_ws
  RETURNING equb_cycle_id, tenant_id, equb_workspace_id
)
INSERT INTO equb.cycle_rule_snapshot
  (tenant_id, equb_cycle_id, version_no, contribution_amount, currency,
   frequency_code, expected_turn_count, selection_method, penalty_rules, rule_payload)
SELECT
  nc.tenant_id, nc.equb_cycle_id, 1, ew.amount::numeric, 'ETB',
  ew.freq, NULL, 'DRAW', '{}'::jsonb,
  jsonb_build_object(
    'contributionAmount', ew.amount,
    'currency', 'ETB',
    'frequencyCode', ew.freq,
    'allowMultiplePositions', true,
    'penaltyType', 'NONE'
  )
FROM new_cycle nc
JOIN empty_ws ew ON ew.equb_workspace_id = nc.equb_workspace_id;

COMMIT;
