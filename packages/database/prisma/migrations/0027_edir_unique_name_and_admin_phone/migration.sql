BEGIN;

CREATE FUNCTION platform.normalize_edir_phone(value text)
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

-- One global identity registry covers registration requests and EDIRs created
-- from either the platform or tenant administration screens.
CREATE TABLE platform.edir_identity (
  identity_type text NOT NULL CHECK (identity_type IN ('NAME', 'ADMIN_PHONE')),
  identity_value text NOT NULL,
  registration_request_id uuid REFERENCES platform.registration_request(registration_request_id) ON DELETE CASCADE,
  edir_workspace_id uuid REFERENCES edir.workspace(edir_workspace_id) ON DELETE CASCADE,
  CONSTRAINT pk_platform_edir_identity PRIMARY KEY (identity_type, identity_value),
  CONSTRAINT ck_platform_edir_identity_owner CHECK (num_nonnulls(registration_request_id, edir_workspace_id) = 1)
);

-- Legacy records may already share an identity. Keep one deterministic
-- reservation for each legacy value so all new requests and workspaces are
-- still prevented from creating additional duplicates.
INSERT INTO platform.edir_identity (identity_type, identity_value, edir_workspace_id)
SELECT DISTINCT ON (lower(btrim(name))) 'NAME', lower(btrim(name)), edir_workspace_id
FROM edir.workspace
ORDER BY lower(btrim(name)), edir_workspace_id;

INSERT INTO platform.edir_identity (identity_type, identity_value, edir_workspace_id)
SELECT DISTINCT ON (phone_key) 'ADMIN_PHONE', phone_key, edir_workspace_id
FROM (
  SELECT edir_workspace_id,
    platform.normalize_edir_phone(profile_json #>> '{administrator,phone}') AS phone_key
  FROM edir.workspace
  WHERE nullif(profile_json #>> '{administrator,phone}', '') IS NOT NULL
) AS existing_phones
ORDER BY phone_key, edir_workspace_id;

INSERT INTO platform.edir_identity (identity_type, identity_value, registration_request_id)
SELECT 'NAME', lower(btrim(workspace_name)), registration_request_id
FROM platform.registration_request
WHERE product_code = 'EDIR' AND status = 'PENDING'
ORDER BY submitted_at, registration_request_id
ON CONFLICT (identity_type, identity_value) DO NOTHING;

INSERT INTO platform.edir_identity (identity_type, identity_value, registration_request_id)
SELECT 'ADMIN_PHONE', platform.normalize_edir_phone(administrator_phone), registration_request_id
FROM platform.registration_request
WHERE product_code = 'EDIR' AND status = 'PENDING'
ORDER BY submitted_at, registration_request_id
ON CONFLICT (identity_type, identity_value) DO NOTHING;

CREATE FUNCTION platform.sync_edir_registration_identity()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
DECLARE
  name_key text;
  phone_key text;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.product_code = 'EDIR' AND OLD.status = 'PENDING' THEN
    IF NEW.product_code = 'EDIR' AND NEW.status = 'APPROVED' THEN
      RETURN NEW;
    END IF;
    DELETE FROM platform.edir_identity WHERE registration_request_id = OLD.registration_request_id;
  END IF;

  IF NEW.product_code <> 'EDIR' OR NEW.status <> 'PENDING' THEN
    RETURN NEW;
  END IF;

  name_key := lower(btrim(NEW.workspace_name));
  phone_key := platform.normalize_edir_phone(NEW.administrator_phone);
  PERFORM pg_advisory_xact_lock(hashtextextended('EDIR_NAME:' || name_key, 0));
  PERFORM pg_advisory_xact_lock(hashtextextended('EDIR_PHONE:' || phone_key, 0));

  INSERT INTO platform.edir_identity (identity_type, identity_value, registration_request_id)
  VALUES ('NAME', name_key, NEW.registration_request_id), ('ADMIN_PHONE', phone_key, NEW.registration_request_id);
  RETURN NEW;
END;
$$;

CREATE FUNCTION platform.sync_edir_workspace_identity()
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
  name_key := lower(btrim(NEW.name));
  phone_key := platform.normalize_edir_phone(NEW.profile_json #>> '{administrator,phone}');
  PERFORM pg_advisory_xact_lock(hashtextextended('EDIR_NAME:' || name_key, 0));
  IF phone_key <> '' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended('EDIR_PHONE:' || phone_key, 0));
  END IF;

  DELETE FROM platform.edir_identity WHERE edir_workspace_id = NEW.edir_workspace_id;
  approval_request_id := nullif(current_setting('app.edir_approval_request_id', true), '')::uuid;
  IF approval_request_id IS NOT NULL THEN
    UPDATE platform.edir_identity
      SET registration_request_id = NULL, edir_workspace_id = NEW.edir_workspace_id
      WHERE registration_request_id = approval_request_id
        AND identity_type = 'NAME' AND identity_value = name_key;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN
      RAISE EXCEPTION 'EDIR registration name reservation is missing.' USING ERRCODE = '23505', CONSTRAINT = 'pk_platform_edir_identity';
    END IF;
    UPDATE platform.edir_identity
      SET registration_request_id = NULL, edir_workspace_id = NEW.edir_workspace_id
      WHERE registration_request_id = approval_request_id
        AND identity_type = 'ADMIN_PHONE' AND identity_value = phone_key;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> 1 THEN
      RAISE EXCEPTION 'EDIR registration phone reservation is missing.' USING ERRCODE = '23505', CONSTRAINT = 'pk_platform_edir_identity';
    END IF;
  ELSE
    INSERT INTO platform.edir_identity (identity_type, identity_value, edir_workspace_id)
    VALUES ('NAME', name_key, NEW.edir_workspace_id);
    IF phone_key <> '' THEN
      INSERT INTO platform.edir_identity (identity_type, identity_value, edir_workspace_id)
      VALUES ('ADMIN_PHONE', phone_key, NEW.edir_workspace_id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_edir_registration_identity
  AFTER INSERT OR UPDATE OF product_code, workspace_name, administrator_phone, status
  ON platform.registration_request
  FOR EACH ROW EXECUTE FUNCTION platform.sync_edir_registration_identity();

CREATE TRIGGER trg_edir_workspace_identity
  AFTER INSERT OR UPDATE OF name, profile_json
  ON edir.workspace
  FOR EACH ROW EXECUTE FUNCTION platform.sync_edir_workspace_identity();

COMMIT;
