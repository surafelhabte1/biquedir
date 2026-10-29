BEGIN;
-- Platform owns entitlement quantity. This is not an EQUB workspace limit.
ALTER TABLE platform.tenant_product_access ADD COLUMN edir_workspace_capacity integer;
UPDATE platform.tenant_product_access SET edir_workspace_capacity = 1 WHERE product_code = 'EDIR';
ALTER TABLE platform.tenant_product_access ADD CONSTRAINT ck_edir_workspace_capacity
  CHECK ((product_code = 'EDIR' AND edir_workspace_capacity IS NOT NULL AND edir_workspace_capacity >= 0)
      OR (product_code <> 'EDIR' AND edir_workspace_capacity IS NULL));
-- Existing provisioning that omits quantity receives the ordinary EDIR limit.
-- Null on insertion receives one; updates cannot null an EDIR quantity.
CREATE FUNCTION platform.default_edir_workspace_capacity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.product_code = 'EDIR' AND NEW.edir_workspace_capacity IS NULL THEN
    NEW.edir_workspace_capacity := 1;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER default_edir_workspace_capacity BEFORE INSERT ON platform.tenant_product_access
  FOR EACH ROW EXECUTE FUNCTION platform.default_edir_workspace_capacity();
COMMIT;
