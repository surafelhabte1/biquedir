BEGIN;

ALTER TABLE equb.advance_round_payment
  ADD COLUMN additional_amount numeric(19,4) NOT NULL DEFAULT 0,
  ADD CONSTRAINT ck_equb_advance_additional_amount
    CHECK (additional_amount >= 0 AND additional_amount <= amount);

-- Preserve the additional-saving portion on advances recorded before this field
-- existed, when their amount matches the cycle's saved contribution rules.
WITH latest_rules AS (
  SELECT DISTINCT ON (equb_cycle_id)
    equb_cycle_id,
    contribution_amount,
    COALESCE(NULLIF(rule_payload->>'hospitalityContribution', '')::numeric, 0) AS additional_amount
  FROM equb.cycle_rule_snapshot
  ORDER BY equb_cycle_id, version_no DESC
)
UPDATE equb.advance_round_payment advance
SET additional_amount = rules.additional_amount
FROM latest_rules rules
WHERE advance.equb_cycle_id = rules.equb_cycle_id
  AND rules.additional_amount > 0
  AND advance.amount = rules.contribution_amount + rules.additional_amount;

COMMIT;
