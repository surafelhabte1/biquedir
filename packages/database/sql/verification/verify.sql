-- BIQUEDIR PostgreSQL Behavioral Verification Suite v1.0
-- Target: corrected physical baseline schema.sql
-- PostgreSQL 15+ (verified target environment: PostgreSQL 16)
--
-- Run AFTER schema.sql has been applied successfully.
-- Run as the schema owner (biquedir) for integrity tests.
-- RLS application-role tests are prepared separately after this suite because
-- PostgreSQL superusers / BYPASSRLS roles can bypass RLS even when FORCE RLS is used.
--
-- Success criterion:
--   Script reaches "BIQUEDIR INTEGRITY VERIFICATION PASS" and ROLLBACK.
-- Any unexpected success/failure raises an exception and stops execution.

\set ON_ERROR_STOP on
BEGIN;

-- ------------------------------------------------------------
-- Helpers
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION pg_temp.assert_true(p_condition boolean, p_message text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT COALESCE(p_condition, false) THEN
    RAISE EXCEPTION 'ASSERTION FAILED: %', p_message;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.expect_failure(
  p_label text,
  p_sql text,
  p_expected_message_fragment text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  v_message text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
    IF p_expected_message_fragment IS NOT NULL
       AND position(lower(p_expected_message_fragment) in lower(v_message)) = 0 THEN
      RAISE EXCEPTION
        'TEST FAILED [%]: statement failed, but with unexpected message. Expected fragment="%", actual="%"',
        p_label, p_expected_message_fragment, v_message;
    END IF;
    RAISE NOTICE 'PASS (expected failure) [%]: %', p_label, v_message;
    RETURN;
  END;

  RAISE EXCEPTION 'TEST FAILED [%]: statement unexpectedly succeeded', p_label;
END $$;

-- ------------------------------------------------------------
-- Deterministic IDs
-- ------------------------------------------------------------
-- Tenants
\set tenant_a '10000000-0000-0000-0000-000000000001'
\set tenant_b '10000000-0000-0000-0000-000000000002'

-- People/users/access
\set person_a '20000000-0000-0000-0000-000000000001'
\set person_b '20000000-0000-0000-0000-000000000002'
\set user_1   '21000000-0000-0000-0000-000000000001'
\set access_a '22000000-0000-0000-0000-000000000001'

-- EDIR
\set edir_ws_a '30000000-0000-0000-0000-000000000001'
\set edir_ws_b '30000000-0000-0000-0000-000000000002'
\set edir_rule_a '31000000-0000-0000-0000-000000000001'
\set edir_member_a '32000000-0000-0000-0000-000000000001'
\set edir_meeting_a '33000000-0000-0000-0000-000000000001'
\set edir_meeting_b '33000000-0000-0000-0000-000000000002'
\set edir_attendance_a '34000000-0000-0000-0000-000000000001'
\set edir_oid_a '35000000-0000-0000-0000-000000000001'
\set edir_obligation_a '36000000-0000-0000-0000-000000000001'

-- EQUB
\set equb_ws_a '40000000-0000-0000-0000-000000000001'
\set equb_ws_b '40000000-0000-0000-0000-000000000002'
\set equb_cycle_a '41000000-0000-0000-0000-000000000001'
\set equb_cycle_b '41000000-0000-0000-0000-000000000002'
\set equb_part_a '42000000-0000-0000-0000-000000000001'
\set equb_session_a '43000000-0000-0000-0000-000000000001'
\set equb_session_b '43000000-0000-0000-0000-000000000002'
\set equb_attendance_a '44000000-0000-0000-0000-000000000001'
\set equb_oid_a '45000000-0000-0000-0000-000000000001'
\set equb_obligation_a '46000000-0000-0000-0000-000000000001'

-- Finance
\set payment_a '50000000-0000-0000-0000-000000000001'
\set payment_usd '50000000-0000-0000-0000-000000000002'
\set allocation_a '51000000-0000-0000-0000-000000000001'
\set allocation_b '51000000-0000-0000-0000-000000000002'

-- Trust / offline
\set trust_a '60000000-0000-0000-0000-000000000001'
\set device_a '70000000-0000-0000-0000-000000000001'
\set client_op '71000000-0000-0000-0000-000000000001'
\set sync_op_a '72000000-0000-0000-0000-000000000001'
\set idem_a '73000000-0000-0000-0000-000000000001'

-- Owner session: set a tenant context so FORCE-RLS owner behavior is deterministic.
SET LOCAL app.tenant_id = :'tenant_a';

-- ------------------------------------------------------------
-- Seed two tenants and cross-tenant reference data
-- ------------------------------------------------------------
INSERT INTO platform.tenant(tenant_id, tenant_code, name, lifecycle_status)
VALUES
  (:'tenant_a', 'VERIFY-A', 'Verification Tenant A', 'ACTIVE'),
  (:'tenant_b', 'VERIFY-B', 'Verification Tenant B', 'ACTIVE');

INSERT INTO platform.person(person_id, tenant_id, given_name)
VALUES
  (:'person_a', :'tenant_a', 'Person A'),
  (:'person_b', :'tenant_b', 'Person B');

INSERT INTO platform.user_account(user_id, login_identifier)
VALUES (:'user_1', 'verify-user-1');

INSERT INTO platform.tenant_access(tenant_access_id, user_id, tenant_id, person_id)
VALUES (:'access_a', :'user_1', :'tenant_a', :'person_a');

SELECT pg_temp.assert_true(
  EXISTS (SELECT 1 FROM platform.tenant_access WHERE tenant_access_id=:'access_a' AND person_id=:'person_a'),
  'valid TenantAccess -> same-tenant Person must succeed'
);

SELECT pg_temp.expect_failure(
  'TenantAccess rejects cross-tenant Person',
  format(
    'INSERT INTO platform.tenant_access(tenant_access_id,user_id,tenant_id,person_id)
     VALUES (%L,%L,%L,%L)',
    '22000000-0000-0000-0000-000000000002', :'user_1', :'tenant_a', :'person_b'
  ),
  'same tenant'
);

-- ------------------------------------------------------------
-- EDIR aggregate integrity
-- ------------------------------------------------------------
INSERT INTO edir.workspace(edir_workspace_id, tenant_id, name)
VALUES
  (:'edir_ws_a', :'tenant_a', 'EDIR A'),
  (:'edir_ws_b', :'tenant_b', 'EDIR B');

INSERT INTO edir.rule_version(
  edir_rule_version_id, tenant_id, edir_workspace_id, version_no,
  effective_from, status, rule_payload
) VALUES (
  :'edir_rule_a', :'tenant_a', :'edir_ws_a', 1,
  now(), 'ACTIVE', '{}'::jsonb
);

INSERT INTO edir.membership(
  edir_membership_id, tenant_id, edir_workspace_id, person_id,
  member_number, current_status, join_date
) VALUES (
  :'edir_member_a', :'tenant_a', :'edir_ws_a', :'person_a',
  'M-001', 'ACTIVE', current_date
);

SELECT pg_temp.expect_failure(
  'EDIR membership rejects cross-tenant Person',
  format(
    'INSERT INTO edir.membership(edir_membership_id,tenant_id,edir_workspace_id,person_id,member_number,current_status,join_date)
     VALUES (%L,%L,%L,%L,%L,%L,current_date)',
    '32000000-0000-0000-0000-000000000002', :'tenant_a', :'edir_ws_a', :'person_b',
    'M-002', 'ACTIVE'
  ),
  'tenant mismatch'
);

INSERT INTO edir.meeting(edir_meeting_id, tenant_id, edir_workspace_id, status)
VALUES
  (:'edir_meeting_a', :'tenant_a', :'edir_ws_a', 'SCHEDULED'),
  (:'edir_meeting_b', :'tenant_b', :'edir_ws_b', 'SCHEDULED');

INSERT INTO edir.attendance(
  edir_attendance_id, tenant_id, edir_meeting_id, edir_membership_id, attendance_status
) VALUES (
  :'edir_attendance_a', :'tenant_a', :'edir_meeting_a', :'edir_member_a', 'PRESENT'
);

SELECT pg_temp.expect_failure(
  'EDIR attendance rejects meeting/member workspace mismatch',
  format(
    'INSERT INTO edir.attendance(edir_attendance_id,tenant_id,edir_meeting_id,edir_membership_id,attendance_status)
     VALUES (%L,%L,%L,%L,%L)',
    '34000000-0000-0000-0000-000000000002', :'tenant_a', :'edir_meeting_b', :'edir_member_a', 'PRESENT'
  ),
  'scope mismatch'
);

-- ------------------------------------------------------------
-- Obligation identity + EDIR finance
-- ------------------------------------------------------------
INSERT INTO finance.obligation_identity(
  obligation_identity_id, tenant_id, domain, obligation_type
) VALUES (
  :'edir_oid_a', :'tenant_a', 'EDIR', 'CONTRIBUTION'
);

INSERT INTO edir.contribution_obligation(
  edir_obligation_id, obligation_identity_id, tenant_id,
  edir_membership_id, edir_rule_version_id, obligation_type,
  due_date, amount, currency, status
) VALUES (
  :'edir_obligation_a', :'edir_oid_a', :'tenant_a',
  :'edir_member_a', :'edir_rule_a', 'CONTRIBUTION',
  current_date, 100.0000, 'ETB', 'DUE'
);

INSERT INTO finance.payment(
  payment_id, tenant_id, payer_person_id, amount, currency,
  payment_method, paid_at, status
) VALUES (
  :'payment_a', :'tenant_a', :'person_a', 100.0000, 'ETB',
  'CASH', now(), 'RECORDED'
);

INSERT INTO finance.payment_allocation(
  payment_allocation_id, tenant_id, payment_id, obligation_identity_id, allocated_amount
) VALUES (
  :'allocation_a', :'tenant_a', :'payment_a', :'edir_oid_a', 100.0000
);

-- Force deferred checks now, not only at final COMMIT.
SET CONSTRAINTS ALL IMMEDIATE;
SET CONSTRAINTS ALL DEFERRED;

SELECT pg_temp.assert_true(
  (SELECT sum(allocated_amount) FROM finance.payment_allocation WHERE payment_id=:'payment_a') = 100.0000,
  'valid ETB allocation should be retained'
);

INSERT INTO finance.payment(
  payment_id, tenant_id, payer_person_id, amount, currency,
  payment_method, paid_at, status
) VALUES (
  :'payment_usd', :'tenant_a', :'person_a', 100.0000, 'USD',
  'CASH', now(), 'RECORDED'
);

SELECT pg_temp.expect_failure(
  'Payment allocation rejects currency mismatch',
  format(
    'INSERT INTO finance.payment_allocation(payment_allocation_id,tenant_id,payment_id,obligation_identity_id,allocated_amount)
     VALUES (%L,%L,%L,%L,50.0000)',
    :'allocation_b', :'tenant_a', :'payment_usd', :'edir_oid_a'
  ),
  'currency'
);

SELECT pg_temp.expect_failure(
  'Payment payer rejects cross-tenant Person',
  format(
    'INSERT INTO finance.payment(payment_id,tenant_id,payer_person_id,amount,currency,payment_method,paid_at,status)
     VALUES (%L,%L,%L,10.0000,%L,%L,now(),%L)',
    '50000000-0000-0000-0000-000000000003', :'tenant_a', :'person_b',
    'ETB', 'CASH', 'RECORDED'
  ),
  'tenant mismatch'
);

-- Over-allocation must fail when the deferred constraint is forced.
SAVEPOINT before_overallocation;
INSERT INTO finance.obligation_identity(
  obligation_identity_id, tenant_id, domain, obligation_type
) VALUES (
  '35000000-0000-0000-0000-000000000002', :'tenant_a', 'EDIR', 'CONTRIBUTION'
);
INSERT INTO edir.contribution_obligation(
  edir_obligation_id, obligation_identity_id, tenant_id,
  edir_membership_id, edir_rule_version_id, obligation_type,
  due_date, amount, currency, status
) VALUES (
  '36000000-0000-0000-0000-000000000002',
  '35000000-0000-0000-0000-000000000002',
  :'tenant_a', :'edir_member_a', :'edir_rule_a', 'CONTRIBUTION',
  current_date, 10.0000, 'ETB', 'DUE'
);
INSERT INTO finance.payment_allocation(
  payment_allocation_id, tenant_id, payment_id, obligation_identity_id, allocated_amount
) VALUES (
  '51000000-0000-0000-0000-000000000003',
  :'tenant_a', :'payment_a',
  '35000000-0000-0000-0000-000000000002',
  1.0000
);
DO $$
DECLARE v_message text;
BEGIN
  BEGIN
    SET CONSTRAINTS ALL IMMEDIATE;
    RAISE EXCEPTION 'TEST FAILED [payment over-allocation]: unexpectedly succeeded';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
    IF position('exceed payment amount' in lower(v_message)) = 0 THEN
      RAISE;
    END IF;
    RAISE NOTICE 'PASS (expected deferred failure) [payment over-allocation]: %', v_message;
  END;
END $$;
ROLLBACK TO SAVEPOINT before_overallocation;
SET CONSTRAINTS ALL DEFERRED;

-- ------------------------------------------------------------
-- EQUB aggregate integrity + obligation identity
-- ------------------------------------------------------------
INSERT INTO equb.workspace(equb_workspace_id, tenant_id, name)
VALUES
  (:'equb_ws_a', :'tenant_a', 'EQUB A'),
  (:'equb_ws_b', :'tenant_b', 'EQUB B');

INSERT INTO equb.cycle(equb_cycle_id, tenant_id, equb_workspace_id, name, lifecycle_status)
VALUES
  (:'equb_cycle_a', :'tenant_a', :'equb_ws_a', 'Cycle A', 'ACTIVE'),
  (:'equb_cycle_b', :'tenant_b', :'equb_ws_b', 'Cycle B', 'ACTIVE');

INSERT INTO equb.cycle_participation(
  cycle_participation_id, tenant_id, equb_cycle_id, person_id, participation_no, current_status
) VALUES (
  :'equb_part_a', :'tenant_a', :'equb_cycle_a', :'person_a', 1, 'ACTIVE'
);

INSERT INTO equb.session(equb_session_id, tenant_id, equb_cycle_id, sequence_no, status)
VALUES
  (:'equb_session_a', :'tenant_a', :'equb_cycle_a', 1, 'SCHEDULED'),
  (:'equb_session_b', :'tenant_b', :'equb_cycle_b', 1, 'SCHEDULED');

INSERT INTO equb.attendance(
  equb_attendance_id, tenant_id, equb_session_id, cycle_participation_id, attendance_status
) VALUES (
  :'equb_attendance_a', :'tenant_a', :'equb_session_a', :'equb_part_a', 'PRESENT'
);

SELECT pg_temp.expect_failure(
  'EQUB attendance rejects session/participation cycle mismatch',
  format(
    'INSERT INTO equb.attendance(equb_attendance_id,tenant_id,equb_session_id,cycle_participation_id,attendance_status)
     VALUES (%L,%L,%L,%L,%L)',
    '44000000-0000-0000-0000-000000000002', :'tenant_a', :'equb_session_b', :'equb_part_a', 'PRESENT'
  ),
  'scope mismatch'
);

INSERT INTO finance.obligation_identity(
  obligation_identity_id, tenant_id, domain, obligation_type
) VALUES (
  :'equb_oid_a', :'tenant_a', 'EQUB', 'CONTRIBUTION'
);

INSERT INTO equb.contribution_schedule_item(
  equb_obligation_id, obligation_identity_id, tenant_id,
  cycle_participation_id, equb_cycle_id, due_session_no,
  amount, currency, status
) VALUES (
  :'equb_obligation_a', :'equb_oid_a', :'tenant_a',
  :'equb_part_a', :'equb_cycle_a', 1,
  50.0000, 'ETB', 'DUE'
);

-- Verify exactly-one obligation resolution trigger with a deliberately orphaned identity.
INSERT INTO finance.obligation_identity(
  obligation_identity_id, tenant_id, domain, obligation_type
) VALUES (
  '45000000-0000-0000-0000-000000000002', :'tenant_a', 'EQUB', 'CONTRIBUTION'
);

SELECT pg_temp.expect_failure(
  'Payment allocation rejects unresolved obligation identity',
  format(
    'INSERT INTO finance.payment_allocation(payment_allocation_id,tenant_id,payment_id,obligation_identity_id,allocated_amount)
     VALUES (%L,%L,%L,%L,1.0000)',
    '51000000-0000-0000-0000-000000000004', :'tenant_a', :'payment_a',
    '45000000-0000-0000-0000-000000000002'
  ),
  'resolve'
);

-- ------------------------------------------------------------
-- Trust Ledger append-only
-- ------------------------------------------------------------
INSERT INTO audit.trust_event(
  trust_event_id, tenant_id, domain, source_type, source_id, event_type
) VALUES (
  :'trust_a', :'tenant_a', 'EDIR', 'MEMBERSHIP', :'edir_member_a', 'VERIFICATION_TEST'
);

SELECT pg_temp.expect_failure(
  'Trust event UPDATE prohibited',
  format('UPDATE audit.trust_event SET event_type=%L WHERE trust_event_id=%L',
         'MUTATED', :'trust_a'),
  'append-only'
);

SELECT pg_temp.expect_failure(
  'Trust event DELETE prohibited',
  format('DELETE FROM audit.trust_event WHERE trust_event_id=%L', :'trust_a'),
  'append-only'
);

-- ------------------------------------------------------------
-- Offline / idempotency
-- ------------------------------------------------------------
INSERT INTO platform.device(device_id, tenant_id, registered_user_id, platform)
VALUES (:'device_a', :'tenant_a', :'user_1', 'ANDROID');

INSERT INTO sync.sync_operation(
  sync_operation_id, tenant_id, device_id, client_operation_id,
  operation_type, target_domain, state, first_queued_at
) VALUES (
  :'sync_op_a', :'tenant_a', :'device_a', :'client_op',
  'CREATE', 'EDIR', 'QUEUED', now()
);

SELECT pg_temp.expect_failure(
  'Sync operation duplicate client operation rejected per tenant/device',
  format(
    'INSERT INTO sync.sync_operation(sync_operation_id,tenant_id,device_id,client_operation_id,operation_type,target_domain,state,first_queued_at)
     VALUES (%L,%L,%L,%L,%L,%L,%L,now())',
    '72000000-0000-0000-0000-000000000002',
    :'tenant_a', :'device_a', :'client_op', 'CREATE', 'EDIR', 'QUEUED'
  ),
  'duplicate key'
);

INSERT INTO sync.idempotency_record(
  idempotency_record_id, tenant_id, device_id, client_operation_id,
  operation_fingerprint, result_status
) VALUES (
  :'idem_a', :'tenant_a', :'device_a', :'client_op',
  repeat('a',64), 'RECORDED'
);

SELECT pg_temp.expect_failure(
  'Idempotency record duplicate client operation rejected per tenant',
  format(
    'INSERT INTO sync.idempotency_record(idempotency_record_id,tenant_id,device_id,client_operation_id,operation_fingerprint,result_status)
     VALUES (%L,%L,%L,%L,%L,%L)',
    '73000000-0000-0000-0000-000000000002',
    :'tenant_a', :'device_a', :'client_op', repeat('b',64), 'RECORDED'
  ),
  'duplicate key'
);

-- ------------------------------------------------------------
-- Structural assertions for RLS configuration
-- (behavioral RLS tests require a non-owner/non-BYPASSRLS application role)
-- ------------------------------------------------------------
SELECT pg_temp.assert_true(
  NOT EXISTS (
    SELECT 1
    FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname IN ('platform','edir','equb','finance','comms','records','sync','audit')
      AND c.relkind='r'
      AND EXISTS (
        SELECT 1 FROM information_schema.columns ic
        WHERE ic.table_schema=n.nspname
          AND ic.table_name=c.relname
          AND ic.column_name='tenant_id'
      )
      AND NOT (c.relrowsecurity AND c.relforcerowsecurity)
      AND NOT (n.nspname='platform' AND c.relname='tenant')
  ),
  'every tenant-scoped application table except platform.tenant must have ENABLE + FORCE RLS'
);

SELECT pg_temp.assert_true(
  NOT EXISTS (
    SELECT 1
    FROM information_schema.columns ic
    WHERE ic.table_schema IN ('platform','edir','equb','finance','comms','records','sync','audit')
      AND ic.column_name='tenant_id'
      AND NOT (ic.table_schema='platform' AND ic.table_name='tenant')
      AND NOT EXISTS (
        SELECT 1
        FROM pg_policies p
        WHERE p.schemaname=ic.table_schema
          AND p.tablename=ic.table_name
          AND p.policyname='tenant_isolation'
      )
  ),
  'every tenant-scoped application table except platform.tenant must have tenant_isolation policy'
);

DO $$ BEGIN RAISE NOTICE 'BIQUEDIR INTEGRITY VERIFICATION PASS'; END $$;
ROLLBACK;
