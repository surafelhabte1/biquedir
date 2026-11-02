BEGIN;

ALTER TABLE platform.tenant ADD COLUMN tenant_type text;

-- Split the historical local demo tenant without deleting or re-keying its
-- records: it remains the EDIR tenant and its EQUB-owned records are reassigned.
DO $$
DECLARE
  edir_tenant_id uuid;
  equb_tenant_id uuid;
  source_person record;
  new_person_id uuid;
  source_role record;
  new_role_id uuid;
  demo_tenant record;
BEGIN
  SELECT tenant_id, tenant_code, name, description, contact_information,
         lifecycle_status, locale, timezone, created_at, updated_at
    INTO demo_tenant
    FROM platform.tenant
    WHERE tenant_code = 'BIQUEDIR-LOCAL-DEMO'
    FOR UPDATE;

  IF FOUND THEN
    edir_tenant_id := demo_tenant.tenant_id;

    IF EXISTS (
      SELECT 1 FROM platform.tenant_product_access
      WHERE tenant_id = edir_tenant_id AND product_code = 'EQUB'
    ) OR EXISTS (
      SELECT 1 FROM equb.workspace WHERE tenant_id = edir_tenant_id
    ) THEN
      IF EXISTS (SELECT 1 FROM platform.tenant WHERE tenant_code = 'BIQUEDIR-LOCAL-DEMO-EQUB') THEN
        RAISE EXCEPTION 'The local demo EQUB tenant already exists; refusing an ambiguous tenant split.';
      END IF;

      INSERT INTO platform.tenant (
        tenant_code, name, description, contact_information, lifecycle_status,
        locale, timezone, created_at, updated_at, tenant_type
      ) VALUES (
        'BIQUEDIR-LOCAL-DEMO-EQUB', demo_tenant.name || ' EQUB',
        demo_tenant.description, demo_tenant.contact_information,
        demo_tenant.lifecycle_status, demo_tenant.locale, demo_tenant.timezone,
        demo_tenant.created_at, demo_tenant.updated_at, 'EQUB'
      ) RETURNING tenant_id INTO equb_tenant_id;

      CREATE TEMP TABLE tenant_split_person_map (
        old_person_id uuid PRIMARY KEY,
        new_person_id uuid NOT NULL UNIQUE
      ) ON COMMIT DROP;

      FOR source_person IN
        SELECT * FROM platform.person WHERE tenant_id = edir_tenant_id
      LOOP
        new_person_id := gen_random_uuid();
        INSERT INTO platform.person (
          person_id, tenant_id, given_name, father_name, grandfather_name,
          display_name, phone, email, identity_type, identity_value, status,
          created_at, updated_at
        ) VALUES (
          new_person_id, equb_tenant_id, source_person.given_name,
          source_person.father_name, source_person.grandfather_name,
          source_person.display_name, source_person.phone, source_person.email,
          source_person.identity_type, source_person.identity_value,
          source_person.status, source_person.created_at, source_person.updated_at
        );
        INSERT INTO tenant_split_person_map VALUES (source_person.person_id, new_person_id);
      END LOOP;

      CREATE TEMP TABLE tenant_split_access_map (
        old_access_id uuid PRIMARY KEY,
        new_access_id uuid NOT NULL UNIQUE
      ) ON COMMIT DROP;
      INSERT INTO tenant_split_access_map
      SELECT tenant_access_id, gen_random_uuid()
      FROM platform.tenant_access WHERE tenant_id = edir_tenant_id;
      INSERT INTO platform.tenant_access (
        tenant_access_id, user_id, tenant_id, person_id, access_status,
        effective_from, effective_to, granted_by_user_id, revoked_by_user_id,
        revoked_at, created_at
      )
      SELECT m.new_access_id, a.user_id, equb_tenant_id, p.new_person_id,
             a.access_status, a.effective_from, a.effective_to,
             a.granted_by_user_id, a.revoked_by_user_id, a.revoked_at, a.created_at
      FROM platform.tenant_access a
      JOIN tenant_split_access_map m ON m.old_access_id = a.tenant_access_id
      LEFT JOIN tenant_split_person_map p ON p.old_person_id = a.person_id;

      CREATE TEMP TABLE tenant_split_role_map (
        old_role_id uuid PRIMARY KEY,
        new_role_id uuid NOT NULL UNIQUE
      ) ON COMMIT DROP;
      FOR source_role IN
        SELECT * FROM platform.role WHERE tenant_id = edir_tenant_id
      LOOP
        new_role_id := gen_random_uuid();
        INSERT INTO platform.role (
          role_id, owner_scope, tenant_id, role_code, name, domain_scope,
          status, created_at
        ) VALUES (
          new_role_id, source_role.owner_scope, equb_tenant_id,
          source_role.role_code, source_role.name, source_role.domain_scope,
          source_role.status, source_role.created_at
        );
        INSERT INTO tenant_split_role_map VALUES (source_role.role_id, new_role_id);
      END LOOP;
      INSERT INTO platform.role_permission (role_id, permission_id)
      SELECT rm.new_role_id, rp.permission_id
      FROM platform.role_permission rp
      JOIN tenant_split_role_map rm ON rm.old_role_id = rp.role_id;
      INSERT INTO platform.role_assignment (
        user_id, role_id, tenant_access_id, tenant_id, domain_scope,
        resource_type, resource_id, effective_from, effective_to,
        assigned_by_user_id, created_at
      )
      SELECT a.user_id, rm.new_role_id, am.new_access_id, equb_tenant_id,
             a.domain_scope, a.resource_type, a.resource_id, a.effective_from,
             a.effective_to, a.assigned_by_user_id, a.created_at
      FROM platform.role_assignment a
      JOIN tenant_split_role_map rm ON rm.old_role_id = a.role_id
      LEFT JOIN tenant_split_access_map am ON am.old_access_id = a.tenant_access_id
      WHERE a.tenant_id = edir_tenant_id;

      ALTER TABLE equb.template DROP CONSTRAINT IF EXISTS fk_equb_template_workspace_scope;
      ALTER TABLE equb.cycle DROP CONSTRAINT IF EXISTS fk_equb_cycle_workspace_scope;
      ALTER TABLE equb.cycle DROP CONSTRAINT IF EXISTS fk_equb_cycle_template_scope;
      ALTER TABLE equb.cycle_rule_snapshot DROP CONSTRAINT IF EXISTS fk_equb_snapshot_cycle_scope;
      ALTER TABLE equb.cycle_participation DROP CONSTRAINT IF EXISTS fk_equb_participation_cycle_scope;

      ALTER TABLE equb.workspace DISABLE TRIGGER USER;
      ALTER TABLE equb.template DISABLE TRIGGER USER;
      ALTER TABLE equb.cycle DISABLE TRIGGER USER;
      ALTER TABLE equb.cycle_rule_snapshot DISABLE TRIGGER USER;
      ALTER TABLE equb.cycle_participation DISABLE TRIGGER USER;
      ALTER TABLE equb.participation_history DISABLE TRIGGER USER;
      ALTER TABLE equb.contribution_schedule_item DISABLE TRIGGER USER;
      ALTER TABLE equb.session DISABLE TRIGGER USER;
      ALTER TABLE equb.attendance DISABLE TRIGGER USER;
      ALTER TABLE equb.hospitality_contribution DISABLE TRIGGER USER;
      ALTER TABLE equb.selection_result DISABLE TRIGGER USER;
      ALTER TABLE equb.turn_assignment DISABLE TRIGGER USER;
      ALTER TABLE equb.payout_authorization DISABLE TRIGGER USER;
      ALTER TABLE equb.payout_fulfillment DISABLE TRIGGER USER;
      ALTER TABLE equb.cycle_reconciliation DISABLE TRIGGER USER;

      UPDATE equb.cycle_participation p
      SET tenant_id = equb_tenant_id, person_id = m.new_person_id
      FROM tenant_split_person_map m
      WHERE p.tenant_id = edir_tenant_id AND p.person_id = m.old_person_id;
      UPDATE equb.workspace SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.template SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.cycle SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.cycle_rule_snapshot SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.participation_history SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.contribution_schedule_item SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.session SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.attendance SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.hospitality_contribution SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.selection_result SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.turn_assignment SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.payout_authorization SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.payout_fulfillment SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;
      UPDATE equb.cycle_reconciliation SET tenant_id = equb_tenant_id WHERE tenant_id = edir_tenant_id;

      ALTER TABLE equb.workspace ENABLE TRIGGER USER;
      ALTER TABLE equb.template ENABLE TRIGGER USER;
      ALTER TABLE equb.cycle ENABLE TRIGGER USER;
      ALTER TABLE equb.cycle_rule_snapshot ENABLE TRIGGER USER;
      ALTER TABLE equb.cycle_participation ENABLE TRIGGER USER;
      ALTER TABLE equb.participation_history ENABLE TRIGGER USER;
      ALTER TABLE equb.contribution_schedule_item ENABLE TRIGGER USER;
      ALTER TABLE equb.session ENABLE TRIGGER USER;
      ALTER TABLE equb.attendance ENABLE TRIGGER USER;
      ALTER TABLE equb.hospitality_contribution ENABLE TRIGGER USER;
      ALTER TABLE equb.selection_result ENABLE TRIGGER USER;
      ALTER TABLE equb.turn_assignment ENABLE TRIGGER USER;
      ALTER TABLE equb.payout_authorization ENABLE TRIGGER USER;
      ALTER TABLE equb.payout_fulfillment ENABLE TRIGGER USER;
      ALTER TABLE equb.cycle_reconciliation ENABLE TRIGGER USER;

      ALTER TABLE equb.template ADD CONSTRAINT fk_equb_template_workspace_scope
        FOREIGN KEY (tenant_id, equb_workspace_id)
        REFERENCES equb.workspace (tenant_id, equb_workspace_id);
      ALTER TABLE equb.cycle
        ADD CONSTRAINT fk_equb_cycle_workspace_scope
          FOREIGN KEY (tenant_id, equb_workspace_id)
          REFERENCES equb.workspace (tenant_id, equb_workspace_id),
        ADD CONSTRAINT fk_equb_cycle_template_scope
          FOREIGN KEY (tenant_id, equb_workspace_id, equb_template_id)
          REFERENCES equb.template (tenant_id, equb_workspace_id, equb_template_id);
      ALTER TABLE equb.cycle_rule_snapshot ADD CONSTRAINT fk_equb_snapshot_cycle_scope
        FOREIGN KEY (tenant_id, equb_cycle_id)
        REFERENCES equb.cycle (tenant_id, equb_cycle_id);
      ALTER TABLE equb.cycle_participation ADD CONSTRAINT fk_equb_participation_cycle_scope
        FOREIGN KEY (tenant_id, equb_cycle_id)
        REFERENCES equb.cycle (tenant_id, equb_cycle_id);

      UPDATE platform.tenant_product_access
      SET tenant_id = equb_tenant_id
      WHERE tenant_id = edir_tenant_id AND product_code = 'EQUB';
    ELSE
      UPDATE platform.tenant SET tenant_type = 'EDIR' WHERE tenant_id = edir_tenant_id;
    END IF;
  END IF;

  UPDATE platform.tenant t
  SET tenant_type = CASE
    WHEN EXISTS (SELECT 1 FROM platform.tenant_product_access a WHERE a.tenant_id=t.tenant_id AND a.product_code='EDIR' AND a.enabled AND a.effective_to IS NULL)
     AND NOT EXISTS (SELECT 1 FROM platform.tenant_product_access a WHERE a.tenant_id=t.tenant_id AND a.product_code='EQUB' AND a.enabled AND a.effective_to IS NULL) THEN 'EDIR'
    WHEN EXISTS (SELECT 1 FROM platform.tenant_product_access a WHERE a.tenant_id=t.tenant_id AND a.product_code='EQUB' AND a.enabled AND a.effective_to IS NULL)
     AND NOT EXISTS (SELECT 1 FROM platform.tenant_product_access a WHERE a.tenant_id=t.tenant_id AND a.product_code='EDIR' AND a.enabled AND a.effective_to IS NULL) THEN 'EQUB'
    WHEN EXISTS (SELECT 1 FROM edir.workspace w WHERE w.tenant_id=t.tenant_id)
     AND NOT EXISTS (SELECT 1 FROM equb.workspace w WHERE w.tenant_id=t.tenant_id) THEN 'EDIR'
    WHEN EXISTS (SELECT 1 FROM equb.workspace w WHERE w.tenant_id=t.tenant_id)
     AND NOT EXISTS (SELECT 1 FROM edir.workspace w WHERE w.tenant_id=t.tenant_id) THEN 'EQUB'
    ELSE t.tenant_type
  END
  WHERE t.tenant_type IS NULL;

  IF EXISTS (SELECT 1 FROM platform.tenant WHERE tenant_type IS NULL) THEN
    RAISE EXCEPTION 'Cannot infer EDIR/EQUB type for every existing tenant; classify empty or mixed tenants before deploying this migration.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM platform.tenant_product_access a
    JOIN platform.tenant t USING (tenant_id)
    WHERE a.enabled AND a.effective_to IS NULL AND a.product_code <> t.tenant_type
  ) THEN
    RAISE EXCEPTION 'A tenant still has active product access that conflicts with its tenant type.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM platform.tenant t
    WHERE (t.tenant_type = 'EDIR' AND EXISTS (SELECT 1 FROM equb.workspace w WHERE w.tenant_id=t.tenant_id))
       OR (t.tenant_type = 'EQUB' AND EXISTS (SELECT 1 FROM edir.workspace w WHERE w.tenant_id=t.tenant_id))
  ) THEN
    RAISE EXCEPTION 'A tenant still owns a workspace for the other product type.';
  END IF;
END $$;

ALTER TABLE platform.tenant
  ALTER COLUMN tenant_type SET NOT NULL,
  ADD CONSTRAINT ck_tenant_type CHECK (tenant_type IN ('EDIR', 'EQUB'));

CREATE FUNCTION platform.check_tenant_type_workspaces() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.tenant_type = 'EDIR' AND EXISTS (
        SELECT 1 FROM equb.workspace w WHERE w.tenant_id = NEW.tenant_id
      )) OR (NEW.tenant_type = 'EQUB' AND EXISTS (
        SELECT 1 FROM edir.workspace w WHERE w.tenant_id = NEW.tenant_id
      )) THEN
    RAISE EXCEPTION 'Tenant type cannot conflict with an existing product workspace';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_tenant_type_workspaces
BEFORE UPDATE OF tenant_type ON platform.tenant
FOR EACH ROW EXECUTE FUNCTION platform.check_tenant_type_workspaces();

CREATE FUNCTION edir.check_workspace_tenant_type() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE selected_type text;
BEGIN
  SELECT tenant_type INTO selected_type FROM platform.tenant WHERE tenant_id = NEW.tenant_id;
  IF selected_type <> 'EDIR' THEN
    RAISE EXCEPTION 'EDIR workspaces require an EDIR tenant';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_workspace_tenant_type
BEFORE INSERT OR UPDATE OF tenant_id ON edir.workspace
FOR EACH ROW EXECUTE FUNCTION edir.check_workspace_tenant_type();

CREATE FUNCTION equb.check_workspace_tenant_type() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE selected_type text;
BEGIN
  SELECT tenant_type INTO selected_type FROM platform.tenant WHERE tenant_id = NEW.tenant_id;
  IF selected_type <> 'EQUB' THEN
    RAISE EXCEPTION 'EQUB workspaces require an EQUB tenant';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_workspace_tenant_type
BEFORE INSERT OR UPDATE OF tenant_id ON equb.workspace
FOR EACH ROW EXECUTE FUNCTION equb.check_workspace_tenant_type();

-- Product access is intrinsic to tenant_type. Preserve the old EDIR limit as
-- tenant configuration, then remove the redundant entitlement table.
ALTER TABLE platform.tenant ADD COLUMN edir_workspace_capacity integer;
UPDATE platform.tenant t
SET edir_workspace_capacity = COALESCE((
  SELECT MIN(a.edir_workspace_capacity)
  FROM platform.tenant_product_access a
  WHERE a.tenant_id = t.tenant_id
    AND a.product_code = 'EDIR'
    AND a.edir_workspace_capacity IS NOT NULL
), 1)
WHERE t.tenant_type = 'EDIR';
ALTER TABLE platform.tenant
  ADD CONSTRAINT ck_tenant_edir_workspace_capacity
    CHECK ((tenant_type = 'EDIR' AND edir_workspace_capacity IS NOT NULL AND edir_workspace_capacity >= 0)
        OR (tenant_type = 'EQUB' AND edir_workspace_capacity IS NULL));

DROP TRIGGER IF EXISTS default_edir_workspace_capacity ON platform.tenant_product_access;
DROP FUNCTION IF EXISTS platform.default_edir_workspace_capacity();
DROP TABLE platform.tenant_product_access;

COMMIT;
