-- "Co-participation" described the relationship from the system's side and said
-- nothing a member would recognise. These rows are the people who hold a share of
-- one position, so that is what they are called.
--
-- Written so each step is skipped when already in place: an earlier run of this
-- rename stopped part-way on a constraint that no longer existed.
DO $$
BEGIN
  IF to_regclass('equb.cycle_co_participation') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE equb.cycle_co_participation RENAME TO position_share_holder';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema='equb' AND table_name='position_share_holder'
                AND column_name='co_participation_id') THEN
    EXECUTE 'ALTER TABLE equb.position_share_holder RENAME COLUMN co_participation_id TO share_holder_id';
  END IF;

  IF to_regclass('equb.pk_equb_co_participation') IS NOT NULL THEN
    EXECUTE 'ALTER INDEX equb.pk_equb_co_participation RENAME TO pk_equb_position_share_holder';
  END IF;
  IF to_regclass('equb.ix_equb_co_participation_primary') IS NOT NULL THEN
    EXECUTE 'ALTER INDEX equb.ix_equb_co_participation_primary RENAME TO ix_equb_share_holder_position';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_constraint
              WHERE conrelid='equb.position_share_holder'::regclass
                AND conname='ck_equb_co_participation_fraction_positive') THEN
    EXECUTE 'ALTER TABLE equb.position_share_holder RENAME CONSTRAINT '
         || 'ck_equb_co_participation_fraction_positive TO ck_equb_share_holder_fraction_positive';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint
              WHERE conrelid='equb.position_share_holder'::regclass
                AND conname='fk_cycle_co_participation_user_id') THEN
    EXECUTE 'ALTER TABLE equb.position_share_holder RENAME CONSTRAINT '
         || 'fk_cycle_co_participation_user_id TO fk_position_share_holder_user_id';
  END IF;
END $$;

-- A share holder is written down by name or linked to an account. The rule that
-- said so was attached to person_id and went with it when that column was
-- dropped, leaving a share with nobody holding it possible. It is restored
-- against the columns that exist now.
ALTER TABLE equb.position_share_holder
  DROP CONSTRAINT IF EXISTS ck_equb_share_holder_identified;
ALTER TABLE equb.position_share_holder
  ADD CONSTRAINT ck_equb_share_holder_identified
  CHECK (user_id IS NOT NULL OR nullif(btrim(person_name), '') IS NOT NULL);

GRANT SELECT, INSERT, UPDATE, DELETE ON equb.position_share_holder TO biquedir_app;
