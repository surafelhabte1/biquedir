BEGIN;
DO $$ DECLARE item record; BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('EDIR_BYLAW_READ', 'Read recorded EDIR human governance bylaws and historical versions within an authorized workspace.'),
    ('EDIR_BYLAW_MANAGE', 'Prepare and adopt EDIR human governance bylaw versions; grants no executable configuration authority.')
  ) AS definitions(code, description) LOOP
    IF EXISTS (SELECT 1 FROM platform.permission WHERE permission_code=item.code AND description IS DISTINCT FROM item.description) THEN
      RAISE EXCEPTION 'Permission definition collision: %', item.code;
    END IF;
    INSERT INTO platform.permission(permission_code,description) VALUES(item.code,item.description) ON CONFLICT(permission_code) DO NOTHING;
  END LOOP;
END $$;
CREATE TABLE edir.bylaw_version (
  bylaw_version_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  edir_workspace_id uuid NOT NULL,
  version_no integer NOT NULL CHECK(version_no>0),
  revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
  title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 200),
  body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 50000),
  status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','EFFECTIVE','SUPERSEDED')),
  adoption_date date,
  effective_from date,
  effective_to date,
  created_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  adopted_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,edir_workspace_id) REFERENCES edir.workspace(tenant_id,edir_workspace_id),
  UNIQUE(edir_workspace_id,version_no),
  UNIQUE(tenant_id,edir_workspace_id,bylaw_version_id),
  CHECK((status='DRAFT' AND adoption_date IS NULL AND effective_from IS NULL AND effective_to IS NULL AND adopted_by_user_id IS NULL)
    OR (status IN ('EFFECTIVE','SUPERSEDED') AND adoption_date IS NOT NULL AND effective_from IS NOT NULL AND adopted_by_user_id IS NOT NULL AND adoption_date<=effective_from
      AND ((status='EFFECTIVE' AND effective_to IS NULL) OR (status='SUPERSEDED' AND effective_to>effective_from))))
);
CREATE UNIQUE INDEX uq_bylaw_draft ON edir.bylaw_version(edir_workspace_id) WHERE status='DRAFT';
CREATE UNIQUE INDEX uq_bylaw_effective ON edir.bylaw_version(edir_workspace_id) WHERE status='EFFECTIVE';
CREATE FUNCTION edir.check_bylaw_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' AND NEW.status<>'DRAFT' THEN RAISE EXCEPTION 'Bylaws must begin as drafts' USING ERRCODE='23514'; END IF;
  PERFORM 1 FROM edir.workspace WHERE tenant_id=NEW.tenant_id AND edir_workspace_id=NEW.edir_workspace_id FOR UPDATE;
  IF TG_OP='UPDATE' THEN
    IF (NEW.bylaw_version_id,NEW.tenant_id,NEW.edir_workspace_id,NEW.version_no,NEW.created_by_user_id,NEW.created_at)
      IS DISTINCT FROM (OLD.bylaw_version_id,OLD.tenant_id,OLD.edir_workspace_id,OLD.version_no,OLD.created_by_user_id,OLD.created_at) THEN
      RAISE EXCEPTION 'Bylaw ownership and identity are immutable' USING ERRCODE='23514';
    END IF;
    IF OLD.status<>'DRAFT' AND NOT (OLD.status='EFFECTIVE' AND NEW.status='SUPERSEDED'
      AND (NEW.title,NEW.body,NEW.revision,NEW.adoption_date,NEW.effective_from,NEW.adopted_by_user_id)
      IS NOT DISTINCT FROM (OLD.title,OLD.body,OLD.revision,OLD.adoption_date,OLD.effective_from,OLD.adopted_by_user_id)) THEN
      RAISE EXCEPTION 'Adopted bylaw content is immutable' USING ERRCODE='23514';
    END IF;
    IF OLD.status='DRAFT' AND NEW.status NOT IN ('DRAFT','EFFECTIVE') THEN RAISE EXCEPTION 'Invalid bylaw transition' USING ERRCODE='23514'; END IF;
  END IF;
  IF NEW.status<>'DRAFT' AND EXISTS(SELECT 1 FROM edir.bylaw_version b WHERE b.edir_workspace_id=NEW.edir_workspace_id
    AND b.bylaw_version_id<>NEW.bylaw_version_id AND b.status<>'DRAFT'
    AND daterange(b.effective_from,b.effective_to,'[)') && daterange(NEW.effective_from,NEW.effective_to,'[)')) THEN
    RAISE EXCEPTION 'Bylaw effective periods overlap' USING ERRCODE='23505';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_bylaw_version BEFORE INSERT OR UPDATE ON edir.bylaw_version FOR EACH ROW EXECUTE FUNCTION edir.check_bylaw_version();
CREATE TABLE edir.bylaw_history (
  bylaw_history_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  edir_workspace_id uuid NOT NULL,
  bylaw_version_id uuid NOT NULL,
  revision integer NOT NULL,
  action text NOT NULL CHECK(action IN ('DRAFT_CREATED','DRAFT_UPDATED','ADOPTED','SUPERSEDED')),
  actor_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(tenant_id,edir_workspace_id,bylaw_version_id) REFERENCES edir.bylaw_version(tenant_id,edir_workspace_id,bylaw_version_id)
);
CREATE INDEX ix_bylaw_history ON edir.bylaw_history(bylaw_version_id,recorded_at);
ALTER TABLE edir.bylaw_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.bylaw_version FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.bylaw_version FOR SELECT USING(tenant_id=app.current_tenant_id());
CREATE POLICY bylaw_insert ON edir.bylaw_version FOR INSERT WITH CHECK(tenant_id=app.current_tenant_id());
CREATE POLICY bylaw_update ON edir.bylaw_version FOR UPDATE USING(tenant_id=app.current_tenant_id()) WITH CHECK(tenant_id=app.current_tenant_id());
ALTER TABLE edir.bylaw_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.bylaw_history FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.bylaw_history FOR SELECT USING(tenant_id=app.current_tenant_id());
CREATE POLICY bylaw_history_insert ON edir.bylaw_history FOR INSERT WITH CHECK(tenant_id=app.current_tenant_id());
GRANT SELECT,INSERT,UPDATE ON edir.bylaw_version TO biquedir_app;
GRANT SELECT,INSERT ON edir.bylaw_history TO biquedir_app;
-- No DELETE policies; history also has no UPDATE policy, even after role reprovisioning.
COMMIT;
