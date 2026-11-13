-- A payout pays the round's whole pot: one full saving from every active position.
-- Draws and round sales used to store a single saving as the payout amount, which
-- the cycle overview, member payout status and the signature step all read.
-- Only rows still holding exactly one saving are corrected, so this is safe to re-run.
BEGIN;

UPDATE equb.payout p
SET amount = rules.contribution_amount * positions.total,
    updated_at = now()
FROM (
  SELECT DISTINCT ON (s.equb_cycle_id) s.tenant_id, s.equb_cycle_id, s.contribution_amount
  FROM equb.cycle_rule_snapshot s
  ORDER BY s.equb_cycle_id, s.version_no DESC
) rules
JOIN (
  SELECT cp.tenant_id, cp.equb_cycle_id, count(*) AS total
  FROM equb.cycle_participation cp
  WHERE cp.current_status = 'ACTIVE'
  GROUP BY cp.tenant_id, cp.equb_cycle_id
) positions
  ON positions.tenant_id = rules.tenant_id AND positions.equb_cycle_id = rules.equb_cycle_id
WHERE p.tenant_id = rules.tenant_id
  AND p.equb_cycle_id = rules.equb_cycle_id
  AND p.amount = rules.contribution_amount
  AND positions.total > 1;

COMMIT;
