-- A position number belongs to the member who holds it now. Removing a member
-- marks their participation INACTIVE but keeps the row for history, so the old
-- unique index on (cycle, position) kept that number locked forever: the app and
-- the enrollment check treat it as free, and the insert then failed with a unique
-- violation. Only ACTIVE participations need to be unique per position; every
-- position lookup (payouts, signatures, draws) already filters on ACTIVE.
-- The unique index is owned by a constraint, so drop the constraint first.
ALTER TABLE equb.cycle_participation
  DROP CONSTRAINT IF EXISTS cycle_participation_equb_cycle_id_participation_no_key;
DROP INDEX IF EXISTS equb.cycle_participation_equb_cycle_id_participation_no_key;

CREATE UNIQUE INDEX uq_equb_active_participation_position
  ON equb.cycle_participation (equb_cycle_id, participation_no)
  WHERE current_status = 'ACTIVE';
