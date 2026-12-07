-- Carry members into the next EQUB cycle.
--
-- continue_next_cycle: set when an officer ticks a member (on the Participants page, from the
--   second-last round) to continue into the next cycle. Read at next-cycle approval to carry them.
-- carried_over: marks a participation created by carry-over so the UI can badge it. Removal
--   until first payment is enforced from payment existence, not this flag.
ALTER TABLE "equb"."cycle_participation"
  ADD COLUMN IF NOT EXISTS "continue_next_cycle" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "carried_over" BOOLEAN NOT NULL DEFAULT false;
