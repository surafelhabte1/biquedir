-- A member often leaves a second number to be reached on, so it is recorded
-- alongside the main one rather than replacing it.
ALTER TABLE platform.person
  ADD COLUMN IF NOT EXISTS alternate_phone text;
