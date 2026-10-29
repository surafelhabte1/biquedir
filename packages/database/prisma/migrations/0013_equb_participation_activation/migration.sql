BEGIN;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('EQUB_PARTICIPATION_READ', 'Read cycle-scoped EQUB participation positions.'),
    ('EQUB_PARTICIPATION_CREATE', 'Enroll a tenant Person in a configured EQUB cycle before activation.'),
    ('EQUB_CYCLE_ACTIVATE', 'Activate a configured EQUB cycle after authoritative readiness checks.')
  ) AS definitions(code, description)
  LOOP
    IF EXISTS (SELECT 1 FROM platform.permission WHERE permission_code=item.code AND description IS DISTINCT FROM item.description) THEN
      RAISE EXCEPTION 'Permission definition collision: %', item.code;
    END IF;
    INSERT INTO platform.permission(permission_code,description) VALUES(item.code,item.description) ON CONFLICT(permission_code) DO NOTHING;
  END LOOP;
END $$;
ALTER TABLE equb.cycle_participation ADD CONSTRAINT ck_equb_participation_no_positive CHECK(participation_no > 0),
  ADD CONSTRAINT fk_equb_participation_cycle_scope FOREIGN KEY(tenant_id,equb_cycle_id) REFERENCES equb.cycle(tenant_id,equb_cycle_id);
CREATE FUNCTION equb.check_participation_person_scope() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE person_tenant uuid;
BEGIN
  IF TG_OP='UPDATE' AND (NEW.person_id IS DISTINCT FROM OLD.person_id OR NEW.equb_cycle_id IS DISTINCT FROM OLD.equb_cycle_id OR NEW.tenant_id IS DISTINCT FROM OLD.tenant_id) THEN
    RAISE EXCEPTION 'Participation identity and cycle ownership cannot be reassigned';
  END IF;
  SELECT tenant_id INTO person_tenant FROM platform.person WHERE person_id=NEW.person_id;
  IF person_tenant IS NULL OR person_tenant<>NEW.tenant_id THEN RAISE EXCEPTION 'Participation Person tenant mismatch'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_participation_person_scope BEFORE INSERT OR UPDATE ON equb.cycle_participation
  FOR EACH ROW EXECUTE FUNCTION equb.check_participation_person_scope();
CREATE FUNCTION equb.check_participation_history_scope() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE participation_tenant uuid;
BEGIN
  SELECT tenant_id INTO participation_tenant FROM equb.cycle_participation WHERE cycle_participation_id=NEW.cycle_participation_id;
  IF participation_tenant IS NULL OR participation_tenant<>NEW.tenant_id THEN RAISE EXCEPTION 'Participation history tenant mismatch'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_participation_history_scope BEFORE INSERT OR UPDATE ON equb.participation_history
  FOR EACH ROW EXECUTE FUNCTION equb.check_participation_history_scope();
CREATE FUNCTION equb.check_new_snapshot_lifecycle() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cycle_status text;
BEGIN
  SELECT lifecycle_status INTO cycle_status FROM equb.cycle WHERE equb_cycle_id=NEW.equb_cycle_id AND tenant_id=NEW.tenant_id FOR UPDATE;
  IF cycle_status IS DISTINCT FROM 'DRAFT' THEN RAISE EXCEPTION 'New rule versions require a draft cycle'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_snapshot_setup_only BEFORE INSERT ON equb.cycle_rule_snapshot
  FOR EACH ROW EXECUTE FUNCTION equb.check_new_snapshot_lifecycle();
CREATE TRIGGER trg_equb_participation_history_immutable BEFORE UPDATE ON equb.participation_history
  FOR EACH ROW EXECUTE FUNCTION equb.protect_configuration_version();
COMMIT;
