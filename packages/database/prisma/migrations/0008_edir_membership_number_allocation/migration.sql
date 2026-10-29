BEGIN;
-- Keep existing member numbers and membership/history identities unchanged.
-- Decimal paper-book numbers, including leading zeros, reserve their numeric
-- position. Non-numeric legacy identifiers remain intact and do not seed it.
ALTER TABLE edir.workspace ADD COLUMN last_member_number bigint NOT NULL DEFAULT 0
  CHECK (last_member_number >= 0);
UPDATE edir.workspace w SET last_member_number = COALESCE((
  SELECT MAX(m.member_number::numeric)::bigint FROM edir.membership m
  WHERE m.tenant_id=w.tenant_id AND m.edir_workspace_id=w.edir_workspace_id
    AND m.member_number ~ '^[0-9]+$'
), 0);
-- An out-of-range legacy numeric identifier fails this transaction rather
-- than truncating a number or silently reassigning an established identity.
COMMIT;
