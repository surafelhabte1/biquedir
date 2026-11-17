-- A co-member on a shared position is recorded for the paper trail, not managed as
-- a member of the organization, so a written name is enough and no person record is
-- required. Either a linked person or a name must identify them.
ALTER TABLE equb.cycle_co_participation
  ALTER COLUMN person_id DROP NOT NULL;

ALTER TABLE equb.cycle_co_participation
  ADD COLUMN IF NOT EXISTS person_name text;

ALTER TABLE equb.cycle_co_participation
  ADD CONSTRAINT ck_equb_co_participation_identified
  CHECK (person_id IS NOT NULL OR person_name IS NOT NULL);

GRANT SELECT, INSERT, UPDATE, DELETE ON equb.cycle_co_participation TO biquedir_app;
