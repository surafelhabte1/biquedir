-- Everything that referred to a person now refers to the account, and the person
-- table goes. Identity already moved onto the account; what is left here is the
-- tenant-level part of a membership, which belongs on tenant_access.

-- What this organization calls them, and their standing in it. Both are per
-- tenant, unlike the name and numbers on the account.
ALTER TABLE platform.tenant_access
  ADD COLUMN IF NOT EXISTS display_name  text,
  ADD COLUMN IF NOT EXISTS member_status text NOT NULL DEFAULT 'ACTIVE';

-- A membership row for every tenant a person belonged to, so dropping the person
-- table cannot lose the fact that they are a member of that organization.
INSERT INTO platform.tenant_access (user_id, tenant_id, display_name, member_status, access_status, effective_from)
SELECT DISTINCT ON (m.user_id, p.tenant_id)
       m.user_id, p.tenant_id,
       COALESCE(NULLIF(p.display_name, ''), concat_ws(' ', p.given_name, p.father_name)),
       p.status, 'ACTIVE', now()
  FROM platform.person p
  JOIN platform.person_user_map m ON m.person_id = p.person_id
 WHERE NOT EXISTS (
         SELECT 1 FROM platform.tenant_access ta
          WHERE ta.user_id = m.user_id AND ta.tenant_id = p.tenant_id
            AND ta.access_status = 'ACTIVE' AND ta.effective_to IS NULL)
 ORDER BY m.user_id, p.tenant_id, p.person_id;

-- Carry the per-tenant label onto memberships that already existed.
UPDATE platform.tenant_access ta
   SET display_name = COALESCE(ta.display_name,
         NULLIF(p.display_name, ''), concat_ws(' ', p.given_name, p.father_name)),
       member_status = p.status
  FROM platform.person p
  JOIN platform.person_user_map m ON m.person_id = p.person_id
 WHERE ta.user_id = m.user_id AND ta.tenant_id = p.tenant_id;

-- The family-period trigger used to lock membership.person_id. Repoint the
-- membership column first and update the trigger function before the relationship
-- rows below are moved; otherwise its UPDATE trigger reads the dropped column.
ALTER TABLE edir.membership ADD COLUMN IF NOT EXISTS user_id uuid;
UPDATE edir.membership x
   SET user_id = m.user_id
  FROM platform.person_user_map m
 WHERE x.person_id = m.person_id;

CREATE OR REPLACE FUNCTION edir.check_family_period()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE member_user uuid;
BEGIN
  SELECT user_id INTO member_user FROM edir.membership
   WHERE edir_membership_id = NEW.edir_membership_id FOR UPDATE;
  IF member_user = NEW.related_user_id THEN
    RAISE EXCEPTION 'Self relationship prohibited' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM edir.relationship r
     WHERE r.edir_membership_id = NEW.edir_membership_id
       AND r.related_user_id = NEW.related_user_id
       AND r.relationship_type = NEW.relationship_type
       AND r.edir_relationship_id <> NEW.edir_relationship_id
       AND daterange(r.effective_from, r.effective_to, '[]') && daterange(NEW.effective_from, NEW.effective_to, '[]')
  ) THEN
    RAISE EXCEPTION 'Relationship periods overlap' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END $$;

-- Repoint every reference. person_id and user_id are different values, so each
-- column is added, filled from the mapping, then replaced.
DO $$
DECLARE
  ref record;
  filled integer;
BEGIN
  FOR ref IN
    SELECT * FROM (VALUES
      ('edir',     'membership',                 'person_id',              'user_id'),
      ('edir',     'office_holder_assignment',   'person_id',              'user_id'),
      ('edir',     'death_event',                'subject_person_id',      'subject_user_id'),
      ('edir',     'relationship',               'related_person_id',      'related_user_id'),
      ('edir',     'family_relationship_request','requester_person_id',    'requester_user_id'),
      ('equb',     'cycle_participation',        'person_id',              'user_id'),
      ('equb',     'cycle_co_participation',     'person_id',              'user_id'),
      ('equb',     'payout_signature',           'signatory_person_id',    'signatory_user_id'),
      ('equb',     'saving_payment_request',     'submitted_by_person_id', 'submitted_by_user_id'),
      ('equb',     'turn_transfer',              'buyer_person_id',        'buyer_user_id'),
      ('equb',     'turn_transfer',              'seller_person_id',       'seller_user_id'),
      ('finance',  'payment',                    'payer_person_id',        'payer_user_id'),
      ('comms',    'notification_preference',    'person_id',              'user_id'),
      ('comms',    'recipient_snapshot',         'person_id',              'user_id')
    ) AS t(sch, tab, old_col, new_col)
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ADD COLUMN IF NOT EXISTS %I uuid', ref.sch, ref.tab, ref.new_col);
    EXECUTE format(
      'UPDATE %I.%I x SET %I = m.user_id FROM platform.person_user_map m WHERE x.%I = m.person_id',
      ref.sch, ref.tab, ref.new_col, ref.old_col);
    -- A value that mapped to nothing would be silently lost.
    EXECUTE format(
      'SELECT count(*) FROM %I.%I x WHERE x.%I IS NOT NULL AND x.%I IS NULL',
      ref.sch, ref.tab, ref.old_col, ref.new_col) INTO filled;
    IF filled > 0 THEN
      RAISE EXCEPTION '%.% : % row(s) could not be repointed', ref.sch, ref.tab, filled;
    END IF;
    EXECUTE format('ALTER TABLE %I.%I DROP COLUMN %I', ref.sch, ref.tab, ref.old_col);
    EXECUTE format(
      'ALTER TABLE %I.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES platform.user_account (user_id)',
      ref.sch, ref.tab, 'fk_' || ref.tab || '_' || ref.new_col, ref.new_col);
  END LOOP;
END $$;

-- Payout winner identity is stored in winner_member_id (a legacy column name),
-- but the API and the new schema treat its value as platform.user_account.user_id.
-- Repoint it explicitly because equb.payout is intentionally not a Prisma model
-- and therefore is not included in the table/column mapping loop above.
ALTER TABLE equb.payout
  DROP CONSTRAINT IF EXISTS fk_payout_winner_person;
UPDATE equb.payout AS payout_row
   SET winner_member_id = mapping.user_id
  FROM platform.person_user_map AS mapping
 WHERE payout_row.winner_member_id = mapping.person_id;
ALTER TABLE equb.payout
  ADD CONSTRAINT fk_payout_winner_user
  FOREIGN KEY (winner_member_id) REFERENCES platform.user_account (user_id);

-- A member number is unique per workspace against the human, as before.
ALTER TABLE edir.membership
  ALTER COLUMN user_id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_edir_membership_workspace_user
  ON edir.membership (edir_workspace_id, user_id);

ALTER TABLE equb.cycle_participation
  ALTER COLUMN user_id SET NOT NULL;

-- tenant_access held the link between an account and its person; the person is
-- now the account, so the link is the row itself.
ALTER TABLE platform.tenant_access DROP COLUMN IF EXISTS person_id;

DROP TABLE platform.person_user_map;
DROP TABLE platform.person;
