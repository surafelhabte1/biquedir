BEGIN;

CREATE FUNCTION platform.normalize_equb_phone(value text)
RETURNS text
LANGUAGE sql
IMMUTABLE
PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  WITH digits AS (
    SELECT regexp_replace(coalesce(value, ''), '[^0-9]', '', 'g') AS number
  )
  SELECT CASE WHEN number LIKE '0%' THEN '251' || substr(number, 2) ELSE number END
  FROM digits;
$$;

-- This non-tenant-scoped registry lets both public registration and tenant
-- workspace creation enforce the same global EQUB identity rules despite RLS.
CREATE TABLE platform.equb_identity (
  identity_type text NOT NULL CHECK (identity_type IN ('NAME', 'ADMIN_PHONE')),
  identity_value text NOT NULL,
  registration_request_id uuid REFERENCES platform.registration_request(registration_request_id) ON DELETE CASCADE,
  equb_workspace_id uuid REFERENCES equb.workspace(equb_workspace_id) ON DELETE CASCADE,
  CONSTRAINT pk_platform_equb_identity PRIMARY KEY (identity_type, identity_value),
  CONSTRAINT ck_platform_equb_identity_owner CHECK (num_nonnulls(registration_request_id, equb_workspace_id) = 1)
);

-- Seed identities already in the directory before enforcing new writes.
INSERT INTO platform.equb_identity (identity_type, identity_value, equb_workspace_id)
SELECT 'NAME', lower(btrim(name)), equb_workspace_id FROM equb.workspace;

-- Existing demo data may have one administrator contact shared by multiple
-- workspaces. Preserve that legacy contact as one reservation; all new
-- registrations and workspaces must claim a previously unused phone.
WITH existing_phones AS (
  SELECT equb_workspace_id,
    platform.normalize_equb_phone(profile_json #>> '{administrator,phone}') AS phone_key
  FROM equb.workspace
  WHERE nullif(profile_json #>> '{administrator,phone}', '') IS NOT NULL
), one_reservation_per_phone AS (
  SELECT DISTINCT ON (phone_key) equb_workspace_id, phone_key
  FROM existing_phones
  ORDER BY phone_key, equb_workspace_id
)
INSERT INTO platform.equb_identity (identity_type, identity_value, equb_workspace_id)
SELECT 'ADMIN_PHONE', phone_key, equb_workspace_id
FROM one_reservation_per_phone;

INSERT INTO platform.equb_identity (identity_type, identity_value, registration_request_id)
SELECT 'NAME', lower(btrim(workspace_name)), registration_request_id
FROM platform.registration_request
WHERE product_code = 'EQUB' AND status = 'PENDING';

INSERT INTO platform.equb_identity (identity_type, identity_value, registration_request_id)
SELECT 'ADMIN_PHONE', platform.normalize_equb_phone(administrator_phone), registration_request_id
FROM platform.registration_request
WHERE product_code = 'EQUB' AND status = 'PENDING';

CREATE FUNCTION platform.sync_equb_registration_identity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  name_key text;
  phone_key text;
BEGIN
  IF TG_TABLE_SCHEMA <> 'platform' THEN
    RAISE EXCEPTION 'Unexpected table for EQUB registration identity trigger.';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.product_code = 'EQUB' AND OLD.status = 'PENDING' THEN
    IF NEW.product_code = 'EQUB' AND NEW.status = 'APPROVED' THEN
      -- Approval moves the reservation to the newly-created workspace later
      -- in this transaction. An error rolls this status update back too.
      RETURN NEW;
    END IF;
    DELETE FROM platform.equb_identity WHERE registration_request_id = OLD.registration_request_id;
  END IF;

  IF NEW.product_code <> 'EQUB' OR NEW.status <> 'PENDING' THEN
    RETURN NEW;
  END IF;

  name_key := lower(btrim(NEW.workspace_name));
  phone_key := platform.normalize_equb_phone(NEW.administrator_phone);
  PERFORM pg_advisory_xact_lock(hashtextextended('EQUB_NAME:' || name_key, 0));
  PERFORM pg_advisory_xact_lock(hashtextextended('EQUB_PHONE:' || phone_key, 0));

  INSERT INTO platform.equb_identity (identity_type, identity_value, registration_request_id)
  VALUES ('NAME', name_key, NEW.registration_request_id), ('ADMIN_PHONE', phone_key, NEW.registration_request_id);
  RETURN NEW;
END;
$$;

CREATE FUNCTION platform.sync_equb_workspace_identity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  name_key text;
  phone_key text;
  approval_request_id uuid;
  affected integer;
BEGIN
  IF TG_TABLE_SCHEMA <> 'equb' THEN
    RAISE EXCEPTION 'Unexpected table for EQUB workspace identity trigger.';
  END IF;

  name_key := lower(btrim(NEW.name));
  phone_key := platform.normalize_equb_phone(NEW.profile_json #>> '{administrator,phone}');
  PERFORM pg_advisory_xact_lock(hashtextextended('EQUB_NAME:' || name_key, 0));
  IF phone_key <> '' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('EQUB_PHONE:' || phone_key, 0));
  END IF;

  DELETE FROM platform.equb_identity WHERE equb_workspace_id = NEW.equb_workspace_id;
  approval_request_id := nullif(current_setting('app.equb_approval_request_id', true), '')::uuid;
  IF approval_request_id IS NOT NULL THEN
    UPDATE platform.equb_identity
      SET registration_request_id = NULL, equb_workspace_id = NEW.equb_workspace_id
      WHERE registration_request_id = approval_request_id
        AND identity_type = 'NAME' AND identity_value = name_key;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN
      RAISE EXCEPTION 'EQUB registration name reservation is missing.' USING ERRCODE = '23505', CONSTRAINT = 'pk_platform_equb_identity';
    END IF;
    UPDATE platform.equb_identity
      SET registration_request_id = NULL, equb_workspace_id = NEW.equb_workspace_id
      WHERE registration_request_id = approval_request_id
        AND identity_type = 'ADMIN_PHONE' AND identity_value = phone_key;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN
      RAISE EXCEPTION 'EQUB registration phone reservation is missing.' USING ERRCODE = '23505', CONSTRAINT = 'pk_platform_equb_identity';
    END IF;
  ELSE
    INSERT INTO platform.equb_identity (identity_type, identity_value, equb_workspace_id)
    VALUES ('NAME', name_key, NEW.equb_workspace_id);
    IF phone_key <> '' THEN
      INSERT INTO platform.equb_identity (identity_type, identity_value, equb_workspace_id)
      VALUES ('ADMIN_PHONE', phone_key, NEW.equb_workspace_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_equb_registration_identity
  AFTER INSERT OR UPDATE OF product_code, workspace_name, administrator_phone, status
  ON platform.registration_request
  FOR EACH ROW EXECUTE FUNCTION platform.sync_equb_registration_identity();

CREATE TRIGGER trg_equb_workspace_identity
  AFTER INSERT OR UPDATE OF name, profile_json
  ON equb.workspace
  FOR EACH ROW EXECUTE FUNCTION platform.sync_equb_workspace_identity();

COMMIT;
