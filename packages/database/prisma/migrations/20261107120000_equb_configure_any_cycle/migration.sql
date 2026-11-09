BEGIN;

-- Cycle settings were only editable while a cycle was a draft, which left officers unable
-- to correct a meeting day, venue or penalty rule once collection had begun. Rule versions
-- remain append-only and immutable, so the history of what applied when is still intact.
DROP TRIGGER IF EXISTS trg_equb_snapshot_setup_only ON equb.cycle_rule_snapshot;
DROP FUNCTION IF EXISTS equb.check_new_snapshot_lifecycle();

COMMIT;
