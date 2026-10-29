BEGIN;
DO $$ DECLARE item record; BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('EDIR_FAMILY_READ', 'Read effective and historical family relationships within an authorized EDIR workspace.'),
    ('EDIR_FAMILY_MANAGE', 'Establish and end EDIR family relationships; grants no Person mutation or benefit authority.')
  ) AS definitions(code, description) LOOP
    IF EXISTS (SELECT 1 FROM platform.permission WHERE permission_code=item.code AND description IS DISTINCT FROM item.description) THEN
      RAISE EXCEPTION 'Permission definition collision: %', item.code;
    END IF;
    INSERT INTO platform.permission(permission_code,description) VALUES(item.code,item.description) ON CONFLICT(permission_code) DO NOTHING;
  END LOOP;
END $$;
ALTER TABLE edir.relationship ADD CONSTRAINT uq_relationship_tenant_workspace UNIQUE(tenant_id,edir_workspace_id,edir_relationship_id);
ALTER TABLE edir.relationship ADD CONSTRAINT ck_family_state_dates CHECK
  ((status <> 'ACTIVE' OR effective_to IS NULL) AND (status <> 'ENDED' OR effective_to IS NOT NULL));
CREATE UNIQUE INDEX uq_family_current ON edir.relationship(edir_membership_id,related_person_id,relationship_type) WHERE status='ACTIVE';
CREATE FUNCTION edir.check_family_period() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE member_person uuid;
BEGIN
  -- Serialize same-membership writes under the restricted connection, not a definer.
  SELECT person_id INTO member_person FROM edir.membership WHERE edir_membership_id=NEW.edir_membership_id FOR UPDATE;
  IF member_person=NEW.related_person_id THEN RAISE EXCEPTION 'Self relationship prohibited' USING ERRCODE='23514'; END IF;
  IF EXISTS (SELECT 1 FROM edir.relationship r WHERE r.edir_membership_id=NEW.edir_membership_id
    AND r.related_person_id=NEW.related_person_id AND r.relationship_type=NEW.relationship_type
    AND r.edir_relationship_id<>NEW.edir_relationship_id
    AND daterange(r.effective_from,r.effective_to,'[]') && daterange(NEW.effective_from,NEW.effective_to,'[]')) THEN
    RAISE EXCEPTION 'Relationship periods overlap' USING ERRCODE='23505';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_family_period BEFORE INSERT OR UPDATE ON edir.relationship FOR EACH ROW EXECUTE FUNCTION edir.check_family_period();
CREATE TABLE edir.relationship_history (
  relationship_history_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  edir_workspace_id uuid NOT NULL,
  edir_relationship_id uuid NOT NULL,
  status text NOT NULL CHECK(status IN ('ACTIVE','ENDED')),
  effective_from date NOT NULL,
  effective_to date,
  actor_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,edir_workspace_id,edir_relationship_id) REFERENCES edir.relationship(tenant_id,edir_workspace_id,edir_relationship_id),
  CHECK((status='ACTIVE' AND effective_to IS NULL) OR (status='ENDED' AND effective_to IS NOT NULL AND effective_to>=effective_from))
);
CREATE INDEX ix_family_history ON edir.relationship_history(edir_relationship_id,recorded_at);
ALTER TABLE edir.relationship_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.relationship_history FORCE ROW LEVEL SECURITY;
CREATE POLICY family_history_read ON edir.relationship_history FOR SELECT USING(tenant_id=app.current_tenant_id());
CREATE POLICY family_history_insert ON edir.relationship_history FOR INSERT WITH CHECK(tenant_id=app.current_tenant_id());
GRANT SELECT,INSERT ON edir.relationship_history TO biquedir_app;
-- No UPDATE/DELETE policy: history stays append-only even after role reprovisioning.
COMMIT;
