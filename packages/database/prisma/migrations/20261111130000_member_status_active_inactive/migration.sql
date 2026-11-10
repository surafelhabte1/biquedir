-- Two things, because the first is what stopped the second.
--
-- 1. Six tenant-scope triggers still read platform.person and NEW.person_id. The
--    person table is gone and the column is user_id, so every write they guard
--    was failing: enrolling a member, recording a payment, adding a membership or
--    a relationship, granting tenant access. Belonging to an organization is now
--    a tenant_access row rather than a column on the person, so that is what they
--    check. Membership is treated as any access record, not only a live one, so
--    revoking someone's access cannot retroactively block writes about them.
--
-- 2. A member is either taking part or not, so WITHDRAWN becomes INACTIVE.
--    participation_history is append-only and protected by its own trigger, so it
--    keeps the wording that was true when each row was written.

CREATE OR REPLACE FUNCTION equb.check_participation_person_scope()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (
       NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.equb_cycle_id IS DISTINCT FROM OLD.equb_cycle_id
       OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id) THEN
    RAISE EXCEPTION 'Participation identity and cycle ownership cannot be reassigned';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM platform.tenant_access ta
     WHERE ta.user_id = NEW.user_id AND ta.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'Participation member does not belong to this tenant';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION edir.check_membership_scope()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE w_tenant uuid;
BEGIN
  SELECT tenant_id INTO w_tenant FROM edir.workspace WHERE edir_workspace_id = NEW.edir_workspace_id;
  IF w_tenant IS NULL OR w_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'EDIR membership workspace tenant mismatch';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM platform.tenant_access ta
     WHERE ta.user_id = NEW.user_id AND ta.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'EDIR membership member does not belong to this tenant';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION edir.check_relationship_scope()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE m_tenant uuid; m_workspace uuid;
BEGIN
  SELECT tenant_id, edir_workspace_id INTO m_tenant, m_workspace
    FROM edir.membership WHERE edir_membership_id = NEW.edir_membership_id;
  IF m_tenant IS NULL OR m_tenant <> NEW.tenant_id OR m_workspace <> NEW.edir_workspace_id THEN
    RAISE EXCEPTION 'EDIR relationship tenant/workspace mismatch';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM platform.tenant_access ta
     WHERE ta.user_id = NEW.related_user_id AND ta.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'EDIR relationship relative does not belong to this tenant';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION edir.check_family_period()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE member_user uuid;
BEGIN
  -- Serialize same-membership writes under the restricted connection, not a definer.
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

CREATE OR REPLACE FUNCTION finance.check_payment_payer_scope()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.payer_user_id IS NULL THEN RETURN NEW; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM platform.tenant_access ta
     WHERE ta.user_id = NEW.payer_user_id AND ta.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'Payment payer does not belong to this tenant';
  END IF;
  RETURN NEW;
END $$;

-- tenant_access no longer carries a person: the row itself is the link, so there
-- is nothing left for this guard to compare.
DROP TRIGGER IF EXISTS trg_tenant_access_person ON platform.tenant_access;
DROP FUNCTION IF EXISTS platform.check_tenant_access_person();

UPDATE equb.cycle_participation    SET current_status = 'INACTIVE' WHERE current_status = 'WITHDRAWN';
UPDATE equb.cycle_co_participation SET current_status = 'INACTIVE' WHERE current_status = 'WITHDRAWN';
