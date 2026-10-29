-- BIQUEDIR PostgreSQL RLS Behavioral Verification Suite v1.0
-- Run AFTER baseline/schema.sql and verification/verify.sql have passed.
-- Run as schema owner: biquedir.
--
-- This suite creates a temporary NOLOGIN application role, grants only the
-- privileges needed for platform.person, seeds two tenants as owner, then
-- SET ROLEs into the application role to prove tenant isolation behavior.
-- All data/role/grants are rolled back at the end.

\set ON_ERROR_STOP on
BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.assert_true(p_condition boolean, p_message text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT COALESCE(p_condition, false) THEN
    RAISE EXCEPTION 'ASSERTION FAILED: %', p_message;
  END IF;
END $$;

\set tenant_a '81000000-0000-0000-0000-000000000001'
\set tenant_b '81000000-0000-0000-0000-000000000002'
\set person_a '82000000-0000-0000-0000-000000000001'
\set person_b '82000000-0000-0000-0000-000000000002'
\set insert_a '82000000-0000-0000-0000-000000000003'
\set insert_b '82000000-0000-0000-0000-000000000004'
\set delete_a '82000000-0000-0000-0000-000000000005'
\set delete_b '82000000-0000-0000-0000-000000000006'

-- Owner seeds test tenants/data. platform.tenant itself is intentionally not RLS-scoped.
INSERT INTO platform.tenant(tenant_id, tenant_code, name, lifecycle_status)
VALUES
  (:'tenant_a','RLS-VERIFY-A','RLS Verification Tenant A','ACTIVE'),
  (:'tenant_b','RLS-VERIFY-B','RLS Verification Tenant B','ACTIVE');

SET LOCAL app.tenant_id = :'tenant_a';
INSERT INTO platform.person(person_id, tenant_id, given_name)
VALUES
  (:'person_a', :'tenant_a', 'Seed A'),
  (:'delete_a', :'tenant_a', 'Delete A');

SET LOCAL app.tenant_id = :'tenant_b';
INSERT INTO platform.person(person_id, tenant_id, given_name)
VALUES
  (:'person_b', :'tenant_b', 'Seed B'),
  (:'delete_b', :'tenant_b', 'Delete B');

RESET app.tenant_id;

-- Temporary application role: explicitly no SUPERUSER and no BYPASSRLS.
CREATE ROLE biquedir_rls_test NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
GRANT USAGE ON SCHEMA platform TO biquedir_rls_test;
GRANT SELECT, INSERT, UPDATE, DELETE ON platform.person TO biquedir_rls_test;

SELECT pg_temp.assert_true(
  NOT EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname='biquedir_rls_test'
      AND (rolsuper OR rolbypassrls)
  ),
  'RLS test role must not be SUPERUSER or BYPASSRLS'
);

-- ------------------------------------------------------------
-- Missing tenant context
-- ------------------------------------------------------------
SET ROLE biquedir_rls_test;

SELECT pg_temp.assert_true(
  (SELECT count(*) FROM platform.person WHERE person_id IN (:'person_a', :'person_b')) = 0,
  'without app.tenant_id, tenant-scoped SELECT must expose zero rows'
);

DO $$
BEGIN
  BEGIN
    INSERT INTO platform.person(person_id, tenant_id, given_name)
    VALUES ('82000000-0000-0000-0000-000000000099',
            '81000000-0000-0000-0000-000000000001',
            'No Context');
    RAISE EXCEPTION 'TEST FAILED [missing context INSERT]: unexpectedly succeeded';
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS (expected RLS failure) [missing context INSERT]: %', SQLERRM;
  END;
END $$;

RESET ROLE;

-- ------------------------------------------------------------
-- Tenant A: SELECT / INSERT / UPDATE / DELETE
-- ------------------------------------------------------------
SET LOCAL app.tenant_id = :'tenant_a';
SET ROLE biquedir_rls_test;

SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM platform.person WHERE person_id=:'person_a'),
  'Tenant A must see Tenant A row'
);
SELECT pg_temp.assert_true(
  NOT EXISTS (SELECT 1 FROM platform.person WHERE person_id=:'person_b'),
  'Tenant A must not see Tenant B row'
);

INSERT INTO platform.person(person_id, tenant_id, given_name)
VALUES (:'insert_a', :'tenant_a', 'Inserted A');

SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM platform.person WHERE person_id=:'insert_a'),
  'Tenant A INSERT for Tenant A must succeed'
);

DO $$
BEGIN
  BEGIN
    INSERT INTO platform.person(person_id, tenant_id, given_name)
    VALUES ('82000000-0000-0000-0000-000000000004',
            '81000000-0000-0000-0000-000000000002',
            'Illegal B');
    RAISE EXCEPTION 'TEST FAILED [Tenant A INSERT Tenant B]: unexpectedly succeeded';
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS (expected RLS failure) [Tenant A INSERT Tenant B]: %', SQLERRM;
  END;
END $$;

UPDATE platform.person SET given_name='Updated A' WHERE person_id=:'person_a';
SELECT pg_temp.assert_true(
  (SELECT given_name='Updated A' FROM platform.person WHERE person_id=:'person_a'),
  'Tenant A UPDATE on Tenant A row must succeed'
);

DO $$
BEGIN
  BEGIN
    UPDATE platform.person
       SET tenant_id='81000000-0000-0000-0000-000000000002'
     WHERE person_id='82000000-0000-0000-0000-000000000001';
    RAISE EXCEPTION 'TEST FAILED [Tenant A moves row to Tenant B]: unexpectedly succeeded';
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'PASS (expected RLS failure) [Tenant A moves row to Tenant B]: %', SQLERRM;
  END;
END $$;

DELETE FROM platform.person WHERE person_id=:'delete_a';
SELECT pg_temp.assert_true(
  NOT EXISTS (SELECT 1 FROM platform.person WHERE person_id=:'delete_a'),
  'Tenant A DELETE on Tenant A row must succeed'
);

-- DELETE against invisible Tenant B row must affect zero rows, not delete it.
DO $$
DECLARE n bigint;
BEGIN
  DELETE FROM platform.person WHERE person_id='82000000-0000-0000-0000-000000000006';
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 0 THEN
    RAISE EXCEPTION 'Tenant A DELETE unexpectedly affected % Tenant B rows', n;
  END IF;
  RAISE NOTICE 'PASS [Tenant A cannot DELETE invisible Tenant B row]';
END $$;

RESET ROLE;
RESET app.tenant_id;

-- Owner confirms Tenant B row survived.
SET LOCAL app.tenant_id = :'tenant_b';
SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM platform.person WHERE person_id=:'delete_b'),
  'Tenant B row must survive Tenant A DELETE attempt'
);
RESET app.tenant_id;

-- ------------------------------------------------------------
-- Tenant switching: transaction-local context
-- ------------------------------------------------------------
SET LOCAL app.tenant_id = :'tenant_b';
SET ROLE biquedir_rls_test;

SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM platform.person WHERE person_id=:'person_b'),
  'after switching to Tenant B, Tenant B row must be visible'
);
SELECT pg_temp.assert_true(
  NOT EXISTS (SELECT 1 FROM platform.person WHERE person_id=:'person_a'),
  'after switching to Tenant B, Tenant A row must be invisible'
);

RESET ROLE;
RESET app.tenant_id;

-- ------------------------------------------------------------
-- Rollback/retry semantics in a nested transaction (savepoint)
-- ------------------------------------------------------------
SAVEPOINT before_context_test;
SET LOCAL app.tenant_id = :'tenant_a';
SET ROLE biquedir_rls_test;
SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM platform.person WHERE person_id=:'person_a'),
  'Tenant A context inside savepoint must work'
);
RESET ROLE;
ROLLBACK TO SAVEPOINT before_context_test;

-- SET LOCAL performed after the savepoint must have been rolled back.
SET ROLE biquedir_rls_test;
SELECT pg_temp.assert_true(
  (SELECT count(*) FROM platform.person WHERE person_id IN (:'person_a', :'person_b')) = 0,
  'rollback to savepoint must not leak the rolled-back tenant context'
);
RESET ROLE;

DO $$ BEGIN RAISE NOTICE 'BIQUEDIR RLS BEHAVIORAL VERIFICATION PASS'; END $$;

-- Removes seeded rows, grants, helper function, and temporary role.
ROLLBACK;
