BEGIN;
DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('EQUB_WORKSPACE_READ', 'Read EQUB workspaces through explicit EQUB authority.'),
    ('EQUB_WORKSPACE_CREATE', 'Establish an EQUB workspace; grants no other operational authority.'),
    ('EQUB_TEMPLATE_READ', 'Read and reuse EQUB workspace template versions.'),
    ('EQUB_TEMPLATE_CREATE', 'Create immutable EQUB workspace template configuration.'),
    ('EQUB_CYCLE_READ', 'Read EQUB cycles and authoritative rule snapshots.'),
    ('EQUB_CYCLE_CREATE', 'Create a draft EQUB cycle with a versioned rule snapshot.'),
    ('EQUB_CYCLE_CONFIGURE', 'Version draft EQUB configuration and mark it READY; grants no activation authority.')
  ) AS definitions(code, description)
  LOOP
    IF EXISTS (SELECT 1 FROM platform.permission WHERE permission_code=item.code AND description IS DISTINCT FROM item.description) THEN
      RAISE EXCEPTION 'Permission definition collision: %', item.code;
    END IF;
    INSERT INTO platform.permission(permission_code,description) VALUES(item.code,item.description) ON CONFLICT(permission_code) DO NOTHING;
  END LOOP;
END $$;

ALTER TABLE equb.template ADD CONSTRAINT ck_equb_template_version_positive CHECK(version_no > 0);
ALTER TABLE equb.cycle_rule_snapshot ADD CONSTRAINT ck_equb_snapshot_version_positive CHECK(version_no > 0),
  ADD CONSTRAINT ck_equb_snapshot_turns_positive CHECK(expected_turn_count IS NULL OR expected_turn_count > 0);

-- Composite references enforce tenant and workspace identity even when RLS hides parents.
ALTER TABLE equb.workspace ADD CONSTRAINT uq_equb_workspace_tenant UNIQUE(tenant_id,equb_workspace_id);
ALTER TABLE equb.template ADD CONSTRAINT uq_equb_template_scope UNIQUE(tenant_id,equb_workspace_id,equb_template_id);
ALTER TABLE equb.cycle ADD CONSTRAINT uq_equb_cycle_tenant UNIQUE(tenant_id,equb_cycle_id);
ALTER TABLE equb.template ADD CONSTRAINT fk_equb_template_workspace_scope
  FOREIGN KEY(tenant_id,equb_workspace_id) REFERENCES equb.workspace(tenant_id,equb_workspace_id);
ALTER TABLE equb.cycle ADD CONSTRAINT fk_equb_cycle_workspace_scope
  FOREIGN KEY(tenant_id,equb_workspace_id) REFERENCES equb.workspace(tenant_id,equb_workspace_id),
  ADD CONSTRAINT fk_equb_cycle_template_scope FOREIGN KEY(tenant_id,equb_workspace_id,equb_template_id)
    REFERENCES equb.template(tenant_id,equb_workspace_id,equb_template_id);
ALTER TABLE equb.cycle_rule_snapshot ADD CONSTRAINT fk_equb_snapshot_cycle_scope
  FOREIGN KEY(tenant_id,equb_cycle_id) REFERENCES equb.cycle(tenant_id,equb_cycle_id);

CREATE FUNCTION equb.protect_configuration_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'EQUB configuration versions are immutable; append a new version';
END $$;
CREATE TRIGGER trg_equb_snapshot_immutable BEFORE UPDATE ON equb.cycle_rule_snapshot
  FOR EACH ROW EXECUTE FUNCTION equb.protect_configuration_version();
CREATE TRIGGER trg_equb_template_configuration_immutable
  BEFORE UPDATE OF configuration_json, version_no, tenant_id, equb_workspace_id ON equb.template
  FOR EACH ROW EXECUTE FUNCTION equb.protect_configuration_version();
COMMIT;
