-- Repair databases where the carry-over columns were missing even though the
-- original migration had already been recorded as applied.
ALTER TABLE "equb"."cycle_participation"
  ADD COLUMN IF NOT EXISTS "continue_next_cycle" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "carried_over" BOOLEAN NOT NULL DEFAULT false;
