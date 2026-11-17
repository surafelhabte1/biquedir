-- PERMANENT, IRREVERSIBLE: hard-deletes the listed EQUB tenants and every row of
-- their data across all schemas. Keeps only "Biquedir Local Demo EQUB".
-- Global user accounts (platform.user_account, auth.*) are NOT removed; only the
-- deleted tenants' access/roles/data are. Runs as one transaction; superuser only.
BEGIN;

-- FK triggers off so tenant-scoped rows can be removed without ordering by dependency.
SET LOCAL session_replication_role = 'replica';

DO $$
DECLARE
  targets uuid[] := ARRAY[
    '2397bfdc-8a25-4d44-937d-ac46b19d8f37', -- gs equb (Nov 6)
    '5bda6bba-9e86-4554-93ae-fdba3aa1c9db', -- megenagna equb
    '23ce2d8c-a4bf-4b0f-8a26-71ca45955089', -- Ednamol equb
    '2ee82d11-7244-47d9-aac8-9f03ac7661f5', -- Atlas equb
    '72f22e08-afe7-4933-9eb3-fc1bd0915bb2', -- test one (Nov 13)
    'd52858e5-3582-4576-8f7f-06c6ba9bf72d', -- gs equb (Nov 13)
    '17b3c633-baff-4bb2-9555-823c68990294'  -- test one (Nov 15)
  ]::uuid[];
  r record;
  removed bigint;
BEGIN
  FOR r IN
    SELECT table_schema, table_name
    FROM information_schema.columns
    WHERE column_name = 'tenant_id'
      AND table_schema IN ('platform','equb','finance','edir','audit','comms','records','sync')
      AND NOT (table_schema = 'platform' AND table_name = 'tenant') -- the tenant row itself goes last
  LOOP
    EXECUTE format('DELETE FROM %I.%I WHERE tenant_id = ANY($1)', r.table_schema, r.table_name) USING targets;
    GET DIAGNOSTICS removed = ROW_COUNT;
    IF removed > 0 THEN
      RAISE NOTICE 'deleted % from %.%', removed, r.table_schema, r.table_name;
    END IF;
  END LOOP;

  DELETE FROM platform.tenant WHERE tenant_id = ANY(targets);
  GET DIAGNOSTICS removed = ROW_COUNT;
  RAISE NOTICE 'deleted % tenant row(s)', removed;
END $$;

COMMIT;

-- Verify what remains.
SELECT name, tenant_code, lifecycle_status FROM platform.tenant WHERE tenant_type = 'EQUB' ORDER BY created_at;
