-- BIQUEDIR Physical PostgreSQL Database Schema v1.0
-- Derived from frozen SRS v1.0, SAD v1.0 and frozen reconciled logical model v1.0.
-- PostgreSQL 15+ recommended.

BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA IF NOT EXISTS app;
CREATE SCHEMA IF NOT EXISTS platform;
CREATE SCHEMA IF NOT EXISTS edir;
CREATE SCHEMA IF NOT EXISTS equb;
CREATE SCHEMA IF NOT EXISTS finance;
CREATE SCHEMA IF NOT EXISTS comms;
CREATE SCHEMA IF NOT EXISTS records;
CREATE SCHEMA IF NOT EXISTS sync;
CREATE SCHEMA IF NOT EXISTS audit;

CREATE OR REPLACE FUNCTION app.current_tenant_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app.touch_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- =========================
-- PLATFORM / ACCESS
-- =========================
CREATE TABLE platform.tenant (
  tenant_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_code text NOT NULL UNIQUE,
  name text NOT NULL,
  lifecycle_status text NOT NULL DEFAULT 'PROVISIONING',
  locale text NOT NULL DEFAULT 'en-ET',
  timezone text NOT NULL DEFAULT 'Africa/Addis_Ababa',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (lifecycle_status IN ('PROVISIONING','ACTIVE','SUSPENDED','DECOMMISSIONING','DECOMMISSIONED'))
);

CREATE TABLE platform.tenant_product_access (
  tenant_product_access_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  product_code text NOT NULL CHECK (product_code IN ('EDIR','EQUB')),
  enabled boolean NOT NULL DEFAULT true,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to > effective_from)
);
CREATE UNIQUE INDEX uq_tenant_product_active ON platform.tenant_product_access(tenant_id, product_code) WHERE effective_to IS NULL;

CREATE TABLE platform.person (
  person_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  given_name text NOT NULL,
  father_name text,
  grandfather_name text,
  display_name text,
  phone text,
  email text,
  identity_type text,
  identity_value text,
  status text NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_person_tenant_name ON platform.person(tenant_id, given_name, father_name);
CREATE INDEX ix_person_tenant_phone ON platform.person(tenant_id, phone) WHERE phone IS NOT NULL;

CREATE TABLE platform.user_account (
  user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  login_identifier text NOT NULL UNIQUE,
  password_hash text,
  account_status text NOT NULL DEFAULT 'ACTIVE',
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE platform.tenant_access (
  tenant_access_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  person_id uuid REFERENCES platform.person(person_id),
  access_status text NOT NULL DEFAULT 'ACTIVE',
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  granted_by_user_id uuid REFERENCES platform.user_account(user_id),
  revoked_by_user_id uuid REFERENCES platform.user_account(user_id),
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to > effective_from)
);
CREATE UNIQUE INDEX uq_tenant_access_active ON platform.tenant_access(user_id, tenant_id) WHERE access_status='ACTIVE' AND effective_to IS NULL;

CREATE TABLE platform.role (
  role_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_scope text NOT NULL CHECK (owner_scope IN ('PLATFORM','TENANT')),
  tenant_id uuid REFERENCES platform.tenant(tenant_id),
  role_code text NOT NULL,
  name text NOT NULL,
  domain_scope text CHECK (domain_scope IS NULL OR domain_scope IN ('PLATFORM','EDIR','EQUB','SHARED')),
  status text NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((owner_scope='PLATFORM' AND tenant_id IS NULL) OR (owner_scope='TENANT' AND tenant_id IS NOT NULL))
);
CREATE UNIQUE INDEX uq_role_platform_code ON platform.role(role_code) WHERE tenant_id IS NULL;
CREATE UNIQUE INDEX uq_role_tenant_code ON platform.role(tenant_id, role_code) WHERE tenant_id IS NOT NULL;

CREATE TABLE platform.permission (
  permission_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  permission_code text NOT NULL UNIQUE,
  description text NOT NULL
);
CREATE TABLE platform.role_permission (
  role_id uuid NOT NULL REFERENCES platform.role(role_id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES platform.permission(permission_id) ON DELETE CASCADE,
  PRIMARY KEY(role_id, permission_id)
);
CREATE TABLE platform.role_assignment (
  role_assignment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  role_id uuid NOT NULL REFERENCES platform.role(role_id),
  tenant_access_id uuid REFERENCES platform.tenant_access(tenant_access_id),
  tenant_id uuid REFERENCES platform.tenant(tenant_id),
  domain_scope text CHECK (domain_scope IS NULL OR domain_scope IN ('PLATFORM','EDIR','EQUB','SHARED')),
  resource_type text,
  resource_id uuid,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  assigned_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to > effective_from)
);
CREATE INDEX ix_role_assignment_user_scope ON platform.role_assignment(user_id, tenant_id, domain_scope) WHERE effective_to IS NULL;

CREATE TABLE platform.device (
  device_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  registered_user_id uuid REFERENCES platform.user_account(user_id),
  device_fingerprint text,
  platform text,
  status text NOT NULL DEFAULT 'ACTIVE',
  registered_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_device_tenant_user ON platform.device(tenant_id, registered_user_id);

CREATE TABLE platform.support_case (
  support_case_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  purpose text NOT NULL,
  status text NOT NULL,
  requested_by_user_id uuid REFERENCES platform.user_account(user_id),
  approved_by_user_id uuid REFERENCES platform.user_account(user_id),
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE TABLE platform.support_access_grant (
  support_grant_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  support_case_id uuid NOT NULL REFERENCES platform.support_case(support_case_id),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  operator_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  scope_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  revoked_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > starts_at)
);

-- =========================
-- SHARED FINANCIAL IDENTITIES
-- =========================
CREATE TABLE finance.obligation_identity (
  obligation_identity_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  domain text NOT NULL CHECK (domain IN ('EDIR','EQUB')),
  obligation_type text NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE finance.collection_reference (
  collection_reference_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  domain text NOT NULL CHECK (domain IN ('EDIR','EQUB')),
  collection_type text NOT NULL,
  edir_meeting_id uuid,
  equb_session_id uuid,
  occurred_at timestamptz,
  status text NOT NULL DEFAULT 'OPEN',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(edir_meeting_id, equb_session_id)=1),
  CHECK ((domain='EDIR' AND edir_meeting_id IS NOT NULL AND equb_session_id IS NULL) OR
         (domain='EQUB' AND equb_session_id IS NOT NULL AND edir_meeting_id IS NULL))
);

-- =========================
-- EDIR
-- =========================
CREATE TABLE edir.workspace (
  edir_workspace_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE',
  profile_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, edir_workspace_id)
);
CREATE INDEX ix_edir_workspace_tenant ON edir.workspace(tenant_id, status);

CREATE TABLE edir.rule_version (
  edir_rule_version_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  version_no integer NOT NULL,
  effective_from timestamptz NOT NULL,
  effective_to timestamptz,
  status text NOT NULL,
  rule_payload jsonb NOT NULL,
  created_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(edir_workspace_id, version_no),
  CHECK (effective_to IS NULL OR effective_to > effective_from)
);

CREATE TABLE edir.membership (
  edir_membership_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  person_id uuid NOT NULL REFERENCES platform.person(person_id),
  member_number text NOT NULL,
  current_status text NOT NULL,
  join_date date NOT NULL,
  exit_date date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(edir_workspace_id, member_number),
  UNIQUE(edir_workspace_id, person_id),
  CHECK (exit_date IS NULL OR exit_date >= join_date)
);
CREATE INDEX ix_edir_membership_person ON edir.membership(tenant_id, person_id);

CREATE TABLE edir.membership_history (
  membership_history_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  status text NOT NULL,
  effective_from timestamptz NOT NULL,
  effective_to timestamptz,
  reason text,
  changed_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to > effective_from)
);
CREATE INDEX ix_edir_membership_history ON edir.membership_history(edir_membership_id, effective_from DESC);

CREATE TABLE edir.relationship (
  edir_relationship_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  related_person_id uuid NOT NULL REFERENCES platform.person(person_id),
  relationship_type text NOT NULL,
  eligibility_category text,
  registered_at timestamptz NOT NULL DEFAULT now(),
  effective_from date NOT NULL,
  effective_to date,
  status text NOT NULL DEFAULT 'ACTIVE',
  verified_by_user_id uuid REFERENCES platform.user_account(user_id),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);
CREATE INDEX ix_edir_relationship_event_lookup ON edir.relationship(edir_membership_id, related_person_id, effective_from, effective_to);

CREATE TABLE edir.contribution_obligation (
  edir_obligation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  obligation_identity_id uuid NOT NULL UNIQUE REFERENCES finance.obligation_identity(obligation_identity_id),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  edir_rule_version_id uuid NOT NULL REFERENCES edir.rule_version(edir_rule_version_id),
  obligation_type text NOT NULL,
  period_start date,
  period_end date,
  due_date date NOT NULL,
  amount numeric(19,4) NOT NULL CHECK(amount >= 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (period_end IS NULL OR period_start IS NULL OR period_end >= period_start)
);
CREATE INDEX ix_edir_obligation_due ON edir.contribution_obligation(tenant_id, due_date, status);

CREATE TABLE edir.penalty (
  edir_penalty_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  edir_obligation_id uuid REFERENCES edir.contribution_obligation(edir_obligation_id),
  edir_rule_version_id uuid NOT NULL REFERENCES edir.rule_version(edir_rule_version_id),
  amount numeric(19,4) NOT NULL CHECK(amount >= 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  reason text NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE edir.exemption (
  edir_exemption_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  edir_obligation_id uuid REFERENCES edir.contribution_obligation(edir_obligation_id),
  edir_penalty_id uuid REFERENCES edir.penalty(edir_penalty_id),
  decision text NOT NULL,
  reason text NOT NULL,
  approved_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  decided_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(edir_obligation_id, edir_penalty_id)>=1)
);

CREATE TABLE edir.meeting (
  edir_meeting_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  scheduled_at timestamptz,
  held_at timestamptz,
  status text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE edir.attendance (
  edir_attendance_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_meeting_id uuid NOT NULL REFERENCES edir.meeting(edir_meeting_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  attendance_status text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(edir_meeting_id, edir_membership_id)
);
CREATE TABLE edir.governance_decision (
  governance_decision_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  edir_meeting_id uuid REFERENCES edir.meeting(edir_meeting_id),
  decision_type text NOT NULL,
  decision_text text NOT NULL,
  effective_date date,
  recorded_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE edir.committee (
  committee_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  name text NOT NULL,
  status text NOT NULL,
  effective_from date,
  effective_to date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from)
);
CREATE TABLE edir.office_holder_assignment (
  office_holder_assignment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  committee_id uuid REFERENCES edir.committee(committee_id),
  office_code text NOT NULL,
  edir_membership_id uuid REFERENCES edir.membership(edir_membership_id),
  person_id uuid REFERENCES platform.person(person_id),
  effective_from date NOT NULL,
  effective_to date,
  appointed_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(edir_membership_id, person_id)>=1),
  CHECK (effective_to IS NULL OR effective_to >= effective_from)
);

CREATE TABLE edir.death_event (
  death_event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  subject_membership_id uuid REFERENCES edir.membership(edir_membership_id),
  subject_person_id uuid REFERENCES platform.person(person_id),
  date_of_death date,
  reported_at timestamptz NOT NULL DEFAULT now(),
  reported_by_user_id uuid REFERENCES platform.user_account(user_id),
  verified_at timestamptz,
  verified_by_user_id uuid REFERENCES platform.user_account(user_id),
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(subject_membership_id, subject_person_id)>=1)
);
CREATE TABLE edir.tirumba_event (
  tirumba_event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  death_event_id uuid NOT NULL REFERENCES edir.death_event(death_event_id),
  recipient_rule_snapshot jsonb NOT NULL,
  message_payload jsonb NOT NULL,
  status text NOT NULL,
  created_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE edir.benefit_rule (
  edir_benefit_rule_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_rule_version_id uuid NOT NULL REFERENCES edir.rule_version(edir_rule_version_id),
  event_type text NOT NULL,
  relationship_category text NOT NULL,
  eligibility_conditions jsonb NOT NULL DEFAULT '{}'::jsonb,
  benefit_method text NOT NULL,
  benefit_amount numeric(19,4),
  benefit_payload jsonb,
  currency char(3) DEFAULT 'ETB',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (benefit_amount IS NULL OR benefit_amount >= 0)
);
CREATE UNIQUE INDEX uq_edir_benefit_rule ON edir.benefit_rule(edir_rule_version_id, event_type, relationship_category);
CREATE TABLE edir.benefit_case (
  benefit_case_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  death_event_id uuid REFERENCES edir.death_event(death_event_id),
  edir_membership_id uuid NOT NULL REFERENCES edir.membership(edir_membership_id),
  eligible_relationship_id uuid REFERENCES edir.relationship(edir_relationship_id),
  edir_rule_version_id uuid NOT NULL REFERENCES edir.rule_version(edir_rule_version_id),
  benefit_type text NOT NULL,
  eligibility_status text NOT NULL,
  status text NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE TABLE edir.benefit_approval (
  benefit_approval_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  benefit_case_id uuid NOT NULL REFERENCES edir.benefit_case(benefit_case_id),
  decision text NOT NULL,
  approved_amount numeric(19,4),
  approved_value_json jsonb,
  currency char(3) DEFAULT 'ETB',
  approver_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  decided_at timestamptz NOT NULL DEFAULT now(),
  CHECK (approved_amount IS NULL OR approved_amount >= 0)
);
CREATE TABLE edir.benefit_fulfillment (
  benefit_fulfillment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  benefit_case_id uuid NOT NULL REFERENCES edir.benefit_case(benefit_case_id),
  benefit_approval_id uuid NOT NULL REFERENCES edir.benefit_approval(benefit_approval_id),
  fulfillment_type text NOT NULL,
  fulfilled_amount numeric(19,4),
  fulfilled_value_json jsonb,
  currency char(3) DEFAULT 'ETB',
  fulfilled_at timestamptz,
  status text NOT NULL,
  reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (fulfilled_amount IS NULL OR fulfilled_amount >= 0)
);

CREATE TABLE edir.historical_register_entry (
  edir_historical_entry_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  edir_workspace_id uuid NOT NULL REFERENCES edir.workspace(edir_workspace_id),
  edir_membership_id uuid REFERENCES edir.membership(edir_membership_id),
  fact_type text NOT NULL,
  effective_date date,
  imported_fact_id uuid,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- =========================
-- EQUB
-- =========================
CREATE TABLE equb.workspace (
  equb_workspace_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  name text NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE',
  profile_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE equb.template (
  equb_template_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_workspace_id uuid NOT NULL REFERENCES equb.workspace(equb_workspace_id),
  name text NOT NULL,
  version_no integer NOT NULL DEFAULT 1,
  configuration_json jsonb NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(equb_workspace_id, name, version_no)
);
CREATE TABLE equb.cycle (
  equb_cycle_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_workspace_id uuid NOT NULL REFERENCES equb.workspace(equb_workspace_id),
  equb_template_id uuid REFERENCES equb.template(equb_template_id),
  predecessor_cycle_id uuid REFERENCES equb.cycle(equb_cycle_id),
  name text NOT NULL,
  lifecycle_status text NOT NULL,
  starts_on date,
  ends_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on)
);
CREATE INDEX ix_equb_cycle_workspace_status ON equb.cycle(equb_workspace_id, lifecycle_status);
CREATE TABLE equb.cycle_rule_snapshot (
  cycle_rule_snapshot_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  version_no integer NOT NULL,
  contribution_amount numeric(19,4) NOT NULL CHECK(contribution_amount > 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  frequency_code text NOT NULL,
  expected_turn_count integer,
  selection_method text NOT NULL,
  penalty_rules jsonb NOT NULL DEFAULT '{}'::jsonb,
  rule_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(equb_cycle_id, version_no)
);
CREATE TABLE equb.cycle_participation (
  cycle_participation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  person_id uuid NOT NULL REFERENCES platform.person(person_id),
  participation_no integer NOT NULL,
  current_status text NOT NULL,
  joined_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(equb_cycle_id, participation_no)
);
CREATE INDEX ix_equb_participation_person ON equb.cycle_participation(equb_cycle_id, person_id);
CREATE TABLE equb.participation_history (
  participation_history_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  cycle_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  status text NOT NULL,
  position_no integer,
  effective_at timestamptz NOT NULL,
  reason text,
  changed_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE equb.contribution_schedule_item (
  equb_obligation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  obligation_identity_id uuid NOT NULL UNIQUE REFERENCES finance.obligation_identity(obligation_identity_id),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  cycle_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  due_session_no integer,
  due_date date,
  amount numeric(19,4) NOT NULL CHECK(amount > 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (due_session_no IS NOT NULL OR due_date IS NOT NULL)
);
CREATE INDEX ix_equb_obligation_due ON equb.contribution_schedule_item(tenant_id, equb_cycle_id, due_date, status);
CREATE TABLE equb.session (
  equb_session_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  sequence_no integer NOT NULL,
  scheduled_at timestamptz,
  held_at timestamptz,
  status text NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(equb_cycle_id, sequence_no)
);
CREATE TABLE equb.attendance (
  equb_attendance_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_session_id uuid NOT NULL REFERENCES equb.session(equb_session_id),
  cycle_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  attendance_status text NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(equb_session_id, cycle_participation_id)
);
CREATE TABLE equb.hospitality_contribution (
  hospitality_contribution_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_session_id uuid NOT NULL REFERENCES equb.session(equb_session_id),
  cycle_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  expected_amount numeric(19,4),
  recorded_amount numeric(19,4),
  currency char(3) NOT NULL DEFAULT 'ETB',
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expected_amount IS NULL OR expected_amount >= 0),
  CHECK (recorded_amount IS NULL OR recorded_amount >= 0)
);
CREATE TABLE equb.selection_result (
  selection_result_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  equb_session_id uuid REFERENCES equb.session(equb_session_id),
  selection_method text NOT NULL,
  selected_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  selected_turn_no integer,
  recorded_by_user_id uuid REFERENCES platform.user_account(user_id),
  approved_by_user_id uuid REFERENCES platform.user_account(user_id),
  selected_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL,
  correction_of_selection_result_id uuid REFERENCES equb.selection_result(selection_result_id)
);
CREATE TABLE equb.turn_assignment (
  equb_turn_assignment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  cycle_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  turn_no integer NOT NULL CHECK(turn_no > 0),
  assignment_method text NOT NULL,
  selection_result_id uuid REFERENCES equb.selection_result(selection_result_id),
  assigned_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL,
  supersedes_turn_assignment_id uuid REFERENCES equb.turn_assignment(equb_turn_assignment_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_equb_active_turn_no ON equb.turn_assignment(equb_cycle_id, turn_no) WHERE status='ACTIVE';
CREATE UNIQUE INDEX uq_equb_active_turn_participation ON equb.turn_assignment(equb_cycle_id, cycle_participation_id) WHERE status='ACTIVE';
CREATE TABLE equb.payout_authorization (
  payout_authorization_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  cycle_participation_id uuid NOT NULL REFERENCES equb.cycle_participation(cycle_participation_id),
  equb_turn_assignment_id uuid NOT NULL REFERENCES equb.turn_assignment(equb_turn_assignment_id),
  authorized_amount numeric(19,4) NOT NULL CHECK(authorized_amount >= 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  approver_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  authorized_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL
);
CREATE TABLE equb.payout_fulfillment (
  payout_fulfillment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  payout_authorization_id uuid NOT NULL REFERENCES equb.payout_authorization(payout_authorization_id),
  fulfilled_amount numeric(19,4) NOT NULL CHECK(fulfilled_amount >= 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  fulfillment_method text,
  external_reference text,
  fulfilled_at timestamptz,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE equb.cycle_reconciliation (
  cycle_reconciliation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  equb_cycle_id uuid NOT NULL REFERENCES equb.cycle(equb_cycle_id),
  status text NOT NULL,
  expected_total numeric(19,4),
  recorded_total numeric(19,4),
  discrepancy_amount numeric(19,4),
  exceptions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  closed_by_user_id uuid REFERENCES platform.user_account(user_id),
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Now that domain collection tables exist, add physical FKs.
ALTER TABLE finance.collection_reference
  ADD CONSTRAINT fk_collection_edir_meeting FOREIGN KEY (edir_meeting_id) REFERENCES edir.meeting(edir_meeting_id),
  ADD CONSTRAINT fk_collection_equb_session FOREIGN KEY (equb_session_id) REFERENCES equb.session(equb_session_id);

-- =========================
-- FINANCIAL RECORDING
-- =========================
CREATE TABLE finance.payment (
  payment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  payer_person_id uuid REFERENCES platform.person(person_id),
  amount numeric(19,4) NOT NULL CHECK(amount > 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  payment_method text NOT NULL,
  paid_at timestamptz NOT NULL,
  external_reference text,
  status text NOT NULL,
  recorded_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_payment_tenant_paid_at ON finance.payment(tenant_id, paid_at DESC);
CREATE UNIQUE INDEX uq_payment_external_ref ON finance.payment(tenant_id, payment_method, external_reference) WHERE external_reference IS NOT NULL;
CREATE TABLE finance.payment_allocation (
  payment_allocation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  payment_id uuid NOT NULL REFERENCES finance.payment(payment_id),
  obligation_identity_id uuid NOT NULL REFERENCES finance.obligation_identity(obligation_identity_id),
  allocated_amount numeric(19,4) NOT NULL CHECK(allocated_amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(payment_id, obligation_identity_id)
);
CREATE INDEX ix_payment_allocation_obligation ON finance.payment_allocation(obligation_identity_id);
CREATE TABLE finance.payment_evidence (
  payment_evidence_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  payment_id uuid NOT NULL REFERENCES finance.payment(payment_id),
  file_id uuid,
  evidence_type text,
  external_reference text,
  captured_by_user_id uuid REFERENCES platform.user_account(user_id),
  captured_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE finance.receipt (
  receipt_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  payment_id uuid NOT NULL REFERENCES finance.payment(payment_id),
  receipt_number text NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL,
  UNIQUE(tenant_id, receipt_number)
);
CREATE TABLE finance.collection_reconciliation (
  collection_reconciliation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  collection_reference_id uuid NOT NULL REFERENCES finance.collection_reference(collection_reference_id),
  status text NOT NULL,
  expected_total numeric(19,4),
  recorded_total numeric(19,4),
  discrepancy_amount numeric(19,4),
  resolved_by_user_id uuid REFERENCES platform.user_account(user_id),
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_collection_reconciliation_current ON finance.collection_reconciliation(collection_reference_id) WHERE status='ACCEPTED';
CREATE TABLE finance.financial_adjustment (
  financial_adjustment_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  record_type text NOT NULL,
  record_id uuid NOT NULL,
  adjustment_type text NOT NULL CHECK(adjustment_type IN ('CORRECTION','REVERSAL')),
  reason text NOT NULL,
  replacement_record_type text,
  replacement_record_id uuid,
  actor_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  adjusted_at timestamptz NOT NULL DEFAULT now()
);

-- =========================
-- FILES / COMMUNICATION
-- =========================
CREATE TABLE records.file_object (
  file_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  object_key text NOT NULL,
  filename text NOT NULL,
  media_type text,
  byte_size bigint CHECK(byte_size IS NULL OR byte_size >= 0),
  sha256_hex char(64),
  status text NOT NULL DEFAULT 'ACTIVE',
  created_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, object_key)
);
CREATE TABLE records.file_association (
  file_association_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  file_id uuid NOT NULL REFERENCES records.file_object(file_id),
  domain text NOT NULL CHECK(domain IN ('PLATFORM','EDIR','EQUB','FINANCE','IMPORT')),
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  purpose text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_file_association_target ON records.file_association(tenant_id, domain, entity_type, entity_id);
ALTER TABLE finance.payment_evidence ADD CONSTRAINT fk_payment_evidence_file FOREIGN KEY(file_id) REFERENCES records.file_object(file_id);

CREATE TABLE comms.communication_event (
  communication_event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  source_domain text NOT NULL CHECK(source_domain IN ('PLATFORM','EDIR','EQUB','SHARED')),
  source_entity_type text,
  source_entity_id uuid,
  event_type text NOT NULL,
  subject text,
  content_payload jsonb NOT NULL,
  status text NOT NULL,
  created_by_user_id uuid REFERENCES platform.user_account(user_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE comms.recipient_snapshot (
  recipient_snapshot_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  communication_event_id uuid NOT NULL REFERENCES comms.communication_event(communication_event_id),
  person_id uuid REFERENCES platform.person(person_id),
  address_value text NOT NULL,
  recipient_role_context text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE comms.delivery_attempt (
  delivery_attempt_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  recipient_snapshot_id uuid NOT NULL REFERENCES comms.recipient_snapshot(recipient_snapshot_id),
  channel text NOT NULL CHECK(channel IN ('PUSH','SMS','USSD','IN_APP','EMAIL')),
  provider_code text,
  attempt_no integer NOT NULL DEFAULT 1 CHECK(attempt_no > 0),
  status text NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz,
  provider_reference text,
  error_code text,
  error_detail text,
  UNIQUE(recipient_snapshot_id, channel, attempt_no)
);
CREATE TABLE comms.acknowledgement (
  acknowledgement_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  communication_event_id uuid NOT NULL REFERENCES comms.communication_event(communication_event_id),
  recipient_snapshot_id uuid NOT NULL REFERENCES comms.recipient_snapshot(recipient_snapshot_id),
  acknowledgement_type text NOT NULL,
  acknowledged_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(communication_event_id, recipient_snapshot_id, acknowledgement_type)
);
CREATE TABLE comms.notification_preference (
  notification_preference_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  person_id uuid REFERENCES platform.person(person_id),
  user_id uuid REFERENCES platform.user_account(user_id),
  scope text NOT NULL,
  channel text NOT NULL,
  enabled boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK(num_nonnulls(person_id,user_id)>=1)
);

-- =========================
-- HISTORICAL DIGITIZATION
-- =========================
CREATE TABLE records.import_batch (
  import_batch_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  domain text NOT NULL CHECK(domain IN ('EDIR','EQUB','SHARED')),
  source_description text NOT NULL,
  operator_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  status text NOT NULL,
  total_count integer NOT NULL DEFAULT 0,
  accepted_count integer NOT NULL DEFAULT 0,
  rejected_count integer NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE TABLE records.source_record (
  source_record_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  import_batch_id uuid NOT NULL REFERENCES records.import_batch(import_batch_id),
  source_type text NOT NULL,
  source_reference text,
  file_id uuid REFERENCES records.file_object(file_id),
  locator text,
  source_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE records.imported_fact (
  imported_fact_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  import_batch_id uuid NOT NULL REFERENCES records.import_batch(import_batch_id),
  source_record_id uuid NOT NULL REFERENCES records.source_record(source_record_id),
  target_domain text NOT NULL,
  target_entity_type text,
  target_entity_id uuid,
  fact_type text NOT NULL,
  effective_date date,
  fact_payload jsonb NOT NULL,
  verification_status text NOT NULL DEFAULT 'UNVERIFIED',
  entered_by_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  entered_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE records.verification_record (
  verification_record_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  imported_fact_id uuid NOT NULL REFERENCES records.imported_fact(imported_fact_id),
  verification_status text NOT NULL CHECK(verification_status IN ('VERIFIED','UNVERIFIED','PARTIALLY_VERIFIED','DISPUTED')),
  verifier_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  verified_at timestamptz NOT NULL DEFAULT now(),
  evidence_file_id uuid REFERENCES records.file_object(file_id),
  note text
);
CREATE TABLE records.import_correction (
  import_correction_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  imported_fact_id uuid NOT NULL REFERENCES records.imported_fact(imported_fact_id),
  correction_type text NOT NULL,
  reason text NOT NULL,
  corrected_fact_payload jsonb,
  corrected_target_entity_type text,
  corrected_target_entity_id uuid,
  actor_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  corrected_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE records.duplicate_candidate (
  duplicate_candidate_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  import_batch_id uuid NOT NULL REFERENCES records.import_batch(import_batch_id),
  source_record_id uuid REFERENCES records.source_record(source_record_id),
  imported_fact_id uuid REFERENCES records.imported_fact(imported_fact_id),
  candidate_entity_type text NOT NULL,
  candidate_entity_id uuid NOT NULL,
  match_basis text NOT NULL,
  match_score numeric(5,4),
  review_status text NOT NULL DEFAULT 'PENDING',
  reviewer_user_id uuid REFERENCES platform.user_account(user_id),
  reviewed_at timestamptz,
  review_note text,
  CHECK(match_score IS NULL OR (match_score >= 0 AND match_score <= 1))
);
ALTER TABLE edir.historical_register_entry ADD CONSTRAINT fk_edir_historical_imported_fact FOREIGN KEY(imported_fact_id) REFERENCES records.imported_fact(imported_fact_id);

-- =========================
-- SYNC / OFFLINE
-- =========================
CREATE TABLE sync.device_data_scope (
  device_data_scope_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES platform.device(device_id),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  domain text NOT NULL CHECK(domain IN ('EDIR','EQUB','SHARED')),
  workspace_id uuid,
  effective_from timestamptz NOT NULL DEFAULT now(),
  effective_to timestamptz,
  status text NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(effective_to IS NULL OR effective_to > effective_from)
);
CREATE TABLE sync.sync_operation (
  sync_operation_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  device_id uuid NOT NULL REFERENCES platform.device(device_id),
  client_operation_id uuid NOT NULL,
  operation_type text NOT NULL,
  target_domain text NOT NULL CHECK(target_domain IN ('PLATFORM','EDIR','EQUB','SHARED')),
  target_entity_type text,
  target_entity_id uuid,
  state text NOT NULL,
  attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count >= 0),
  first_queued_at timestamptz NOT NULL,
  last_attempt_at timestamptz,
  synchronized_at timestamptz,
  error_code text,
  error_detail text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, device_id, client_operation_id)
);
CREATE INDEX ix_sync_operation_pending ON sync.sync_operation(tenant_id, device_id, state, first_queued_at);
CREATE TABLE sync.idempotency_record (
  idempotency_record_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  device_id uuid REFERENCES platform.device(device_id),
  client_operation_id uuid NOT NULL,
  idempotency_key text,
  operation_fingerprint char(64) NOT NULL,
  result_entity_type text,
  result_entity_id uuid,
  result_status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(tenant_id, client_operation_id)
);
CREATE TABLE sync.sync_conflict (
  sync_conflict_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  sync_operation_id uuid NOT NULL REFERENCES sync.sync_operation(sync_operation_id),
  conflict_type text NOT NULL,
  server_reference jsonb,
  client_reference jsonb,
  status text NOT NULL DEFAULT 'OPEN',
  detected_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_sync_conflict_open ON sync.sync_conflict(sync_operation_id) WHERE status='OPEN';
CREATE TABLE sync.conflict_resolution (
  conflict_resolution_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  sync_conflict_id uuid NOT NULL REFERENCES sync.sync_conflict(sync_conflict_id),
  decision text NOT NULL,
  actor_user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  resolved_at timestamptz NOT NULL DEFAULT now(),
  resulting_operation_id uuid REFERENCES sync.sync_operation(sync_operation_id),
  note text
);
CREATE TABLE sync.sync_cursor (
  sync_cursor_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  device_id uuid NOT NULL REFERENCES platform.device(device_id),
  domain text NOT NULL,
  scope_key text NOT NULL,
  cursor_value text NOT NULL,
  last_synced_at timestamptz NOT NULL,
  UNIQUE(device_id, domain, scope_key)
);

-- =========================
-- AUDIT / TRUST
-- =========================
CREATE TABLE audit.audit_event (
  audit_event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES platform.tenant(tenant_id),
  actor_user_id uuid REFERENCES platform.user_account(user_id),
  effective_actor_user_id uuid REFERENCES platform.user_account(user_id),
  domain text NOT NULL,
  resource_type text,
  resource_id uuid,
  action text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  correlation_id uuid,
  context_json jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX ix_audit_tenant_time ON audit.audit_event(tenant_id, occurred_at DESC);
CREATE INDEX ix_audit_resource ON audit.audit_event(tenant_id, domain, resource_type, resource_id, occurred_at DESC);
CREATE TABLE audit.trust_event (
  trust_event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  domain text NOT NULL,
  source_type text NOT NULL,
  source_id uuid NOT NULL,
  event_type text NOT NULL,
  audit_event_id uuid REFERENCES audit.audit_event(audit_event_id),
  prior_trust_event_id uuid REFERENCES audit.trust_event(trust_event_id),
  correction_of_trust_event_id uuid REFERENCES audit.trust_event(trust_event_id),
  payload_hash char(64),
  chain_hash char(64),
  integrity_metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_trust_tenant_time ON audit.trust_event(tenant_id, occurred_at DESC);
CREATE TABLE audit.audit_access_record (
  audit_access_record_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES platform.tenant(tenant_id),
  user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  action text NOT NULL,
  scope_filter jsonb NOT NULL DEFAULT '{}'::jsonb,
  support_case_id uuid REFERENCES platform.support_case(support_case_id),
  occurred_at timestamptz NOT NULL DEFAULT now()
);

-- =========================
-- CROSS-DOMAIN PHYSICAL INTEGRITY TRIGGERS
-- =========================
CREATE OR REPLACE FUNCTION finance.check_obligation_identity_resolution() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE e_count int; q_count int; d text; t uuid;
BEGIN
  SELECT domain, tenant_id INTO d,t FROM finance.obligation_identity WHERE obligation_identity_id=NEW.obligation_identity_id;
  SELECT count(*) INTO e_count FROM edir.contribution_obligation WHERE obligation_identity_id=NEW.obligation_identity_id;
  SELECT count(*) INTO q_count FROM equb.contribution_schedule_item WHERE obligation_identity_id=NEW.obligation_identity_id;
  IF e_count + q_count <> 1 THEN RAISE EXCEPTION 'ObligationIdentity % must resolve to exactly one domain obligation', NEW.obligation_identity_id; END IF;
  IF (d='EDIR' AND e_count<>1) OR (d='EQUB' AND q_count<>1) THEN RAISE EXCEPTION 'ObligationIdentity % domain mismatch', NEW.obligation_identity_id; END IF;
  IF NEW.tenant_id <> t THEN RAISE EXCEPTION 'Tenant mismatch for obligation identity %', NEW.obligation_identity_id; END IF;
  RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER trg_payment_allocation_obligation_resolution
AFTER INSERT OR UPDATE ON finance.payment_allocation DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION finance.check_obligation_identity_resolution();

CREATE OR REPLACE FUNCTION finance.check_edir_obligation_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE d text; t uuid;
BEGIN
 SELECT domain,tenant_id INTO d,t FROM finance.obligation_identity WHERE obligation_identity_id=NEW.obligation_identity_id;
 IF d <> 'EDIR' OR t <> NEW.tenant_id THEN RAISE EXCEPTION 'EDIR obligation identity domain/tenant mismatch'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_obligation_identity BEFORE INSERT OR UPDATE ON edir.contribution_obligation FOR EACH ROW EXECUTE FUNCTION finance.check_edir_obligation_identity();

CREATE OR REPLACE FUNCTION finance.check_equb_obligation_identity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE d text; t uuid;
BEGIN
 SELECT domain,tenant_id INTO d,t FROM finance.obligation_identity WHERE obligation_identity_id=NEW.obligation_identity_id;
 IF d <> 'EQUB' OR t <> NEW.tenant_id THEN RAISE EXCEPTION 'EQUB obligation identity domain/tenant mismatch'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_obligation_identity BEFORE INSERT OR UPDATE ON equb.contribution_schedule_item FOR EACH ROW EXECUTE FUNCTION finance.check_equb_obligation_identity();

CREATE OR REPLACE FUNCTION finance.check_collection_reference_target() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE target_tenant uuid;
BEGIN
 IF NEW.domain='EDIR' THEN
   SELECT tenant_id INTO target_tenant FROM edir.meeting WHERE edir_meeting_id=NEW.edir_meeting_id;
 ELSE
   SELECT tenant_id INTO target_tenant FROM equb.session WHERE equb_session_id=NEW.equb_session_id;
 END IF;
 IF target_tenant IS NULL OR target_tenant <> NEW.tenant_id THEN RAISE EXCEPTION 'CollectionReference target tenant mismatch'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER trg_collection_reference_target BEFORE INSERT OR UPDATE ON finance.collection_reference FOR EACH ROW EXECUTE FUNCTION finance.check_collection_reference_target();

CREATE OR REPLACE FUNCTION finance.check_payment_allocation_total() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE p uuid; allocated numeric(19,4); paid numeric(19,4);
BEGIN
 p := COALESCE(NEW.payment_id, OLD.payment_id);
 SELECT COALESCE(sum(allocated_amount),0) INTO allocated FROM finance.payment_allocation WHERE payment_id=p;
 SELECT amount INTO paid FROM finance.payment WHERE payment_id=p;
 IF allocated > paid THEN RAISE EXCEPTION 'Payment allocations (%) exceed payment amount (%) for %', allocated, paid, p; END IF;
 RETURN COALESCE(NEW,OLD);
END $$;
CREATE CONSTRAINT TRIGGER trg_payment_allocation_total AFTER INSERT OR UPDATE OR DELETE ON finance.payment_allocation DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION finance.check_payment_allocation_total();

CREATE OR REPLACE FUNCTION equb.check_payout_fulfillment_total() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE a uuid; fulfilled numeric(19,4); authorized numeric(19,4);
BEGIN
 a := COALESCE(NEW.payout_authorization_id, OLD.payout_authorization_id);
 SELECT COALESCE(sum(fulfilled_amount),0) INTO fulfilled FROM equb.payout_fulfillment WHERE payout_authorization_id=a AND status NOT IN ('REVERSED','CANCELLED');
 SELECT authorized_amount INTO authorized FROM equb.payout_authorization WHERE payout_authorization_id=a;
 IF fulfilled > authorized THEN RAISE EXCEPTION 'Payout fulfillment exceeds authorization'; END IF;
 RETURN COALESCE(NEW,OLD);
END $$;
CREATE CONSTRAINT TRIGGER trg_payout_fulfillment_total AFTER INSERT OR UPDATE OR DELETE ON equb.payout_fulfillment DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION equb.check_payout_fulfillment_total();


-- =========================
-- TENANT / AGGREGATE / CURRENCY INTEGRITY
-- =========================

CREATE OR REPLACE FUNCTION platform.check_tenant_access_person() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE p_tenant uuid;
BEGIN
  IF NEW.person_id IS NULL THEN RETURN NEW; END IF;
  SELECT tenant_id INTO p_tenant FROM platform.person WHERE person_id=NEW.person_id;
  IF p_tenant IS NULL OR p_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'TenantAccess person must belong to the same tenant';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_tenant_access_person
BEFORE INSERT OR UPDATE ON platform.tenant_access
FOR EACH ROW EXECUTE FUNCTION platform.check_tenant_access_person();

CREATE OR REPLACE FUNCTION edir.check_membership_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE w_tenant uuid; p_tenant uuid;
BEGIN
  SELECT tenant_id INTO w_tenant FROM edir.workspace WHERE edir_workspace_id=NEW.edir_workspace_id;
  SELECT tenant_id INTO p_tenant FROM platform.person WHERE person_id=NEW.person_id;
  IF w_tenant IS NULL OR w_tenant <> NEW.tenant_id OR p_tenant IS NULL OR p_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'EDIR membership workspace/person tenant mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_membership_scope
BEFORE INSERT OR UPDATE ON edir.membership
FOR EACH ROW EXECUTE FUNCTION edir.check_membership_scope();

CREATE OR REPLACE FUNCTION edir.check_rule_version_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE w_tenant uuid;
BEGIN
  SELECT tenant_id INTO w_tenant FROM edir.workspace WHERE edir_workspace_id=NEW.edir_workspace_id;
  IF w_tenant IS NULL OR w_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'EDIR rule version workspace tenant mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_rule_version_scope
BEFORE INSERT OR UPDATE ON edir.rule_version
FOR EACH ROW EXECUTE FUNCTION edir.check_rule_version_scope();

CREATE OR REPLACE FUNCTION edir.check_relationship_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE m_tenant uuid; m_workspace uuid; p_tenant uuid;
BEGIN
  SELECT tenant_id, edir_workspace_id INTO m_tenant, m_workspace
    FROM edir.membership WHERE edir_membership_id=NEW.edir_membership_id;
  SELECT tenant_id INTO p_tenant FROM platform.person WHERE person_id=NEW.related_person_id;
  IF m_tenant IS NULL OR m_tenant <> NEW.tenant_id OR m_workspace <> NEW.edir_workspace_id
     OR p_tenant IS NULL OR p_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'EDIR relationship tenant/workspace mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_relationship_scope
BEFORE INSERT OR UPDATE ON edir.relationship
FOR EACH ROW EXECUTE FUNCTION edir.check_relationship_scope();

CREATE OR REPLACE FUNCTION edir.check_contribution_obligation_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE m_tenant uuid; m_workspace uuid; r_tenant uuid; r_workspace uuid;
BEGIN
  SELECT tenant_id, edir_workspace_id INTO m_tenant, m_workspace
    FROM edir.membership WHERE edir_membership_id=NEW.edir_membership_id;
  SELECT tenant_id, edir_workspace_id INTO r_tenant, r_workspace
    FROM edir.rule_version WHERE edir_rule_version_id=NEW.edir_rule_version_id;
  IF m_tenant IS NULL OR r_tenant IS NULL OR m_tenant <> NEW.tenant_id OR r_tenant <> NEW.tenant_id
     OR m_workspace <> r_workspace THEN
    RAISE EXCEPTION 'EDIR obligation membership/rule scope mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_contribution_obligation_scope
BEFORE INSERT OR UPDATE ON edir.contribution_obligation
FOR EACH ROW EXECUTE FUNCTION edir.check_contribution_obligation_scope();

CREATE OR REPLACE FUNCTION edir.check_attendance_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE mt uuid; mw uuid; pt uuid; pw uuid;
BEGIN
  SELECT tenant_id, edir_workspace_id INTO mt, mw FROM edir.meeting WHERE edir_meeting_id=NEW.edir_meeting_id;
  SELECT tenant_id, edir_workspace_id INTO pt, pw FROM edir.membership WHERE edir_membership_id=NEW.edir_membership_id;
  IF mt IS NULL OR pt IS NULL OR mt <> NEW.tenant_id OR pt <> NEW.tenant_id OR mw <> pw THEN
    RAISE EXCEPTION 'EDIR attendance meeting/membership scope mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_attendance_scope
BEFORE INSERT OR UPDATE ON edir.attendance
FOR EACH ROW EXECUTE FUNCTION edir.check_attendance_scope();

CREATE OR REPLACE FUNCTION edir.check_benefit_case_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE mt uuid; mw uuid; rt uuid; rw uuid; dt uuid; dw uuid; rel_t uuid; rel_w uuid;
BEGIN
  SELECT tenant_id, edir_workspace_id INTO mt, mw
    FROM edir.membership WHERE edir_membership_id=NEW.edir_membership_id;
  SELECT tenant_id, edir_workspace_id INTO rt, rw
    FROM edir.rule_version WHERE edir_rule_version_id=NEW.edir_rule_version_id;

  IF NEW.death_event_id IS NOT NULL THEN
    SELECT tenant_id, edir_workspace_id INTO dt, dw
      FROM edir.death_event WHERE death_event_id=NEW.death_event_id;
  ELSE
    dt := NEW.tenant_id; dw := NEW.edir_workspace_id;
  END IF;

  IF NEW.eligible_relationship_id IS NOT NULL THEN
    SELECT tenant_id, edir_workspace_id INTO rel_t, rel_w
      FROM edir.relationship WHERE edir_relationship_id=NEW.eligible_relationship_id;
  ELSE
    rel_t := NEW.tenant_id; rel_w := NEW.edir_workspace_id;
  END IF;

  IF mt IS NULL OR rt IS NULL OR mt <> NEW.tenant_id OR rt <> NEW.tenant_id
     OR dt <> NEW.tenant_id OR rel_t <> NEW.tenant_id
     OR mw <> NEW.edir_workspace_id OR rw <> NEW.edir_workspace_id
     OR dw <> NEW.edir_workspace_id OR rel_w <> NEW.edir_workspace_id THEN
    RAISE EXCEPTION 'EDIR benefit case tenant/workspace scope mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_benefit_case_scope
BEFORE INSERT OR UPDATE ON edir.benefit_case
FOR EACH ROW EXECUTE FUNCTION edir.check_benefit_case_scope();

CREATE OR REPLACE FUNCTION edir.check_benefit_fulfillment_integrity() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE approval_case uuid; approval_tenant uuid; approval_currency char(3);
BEGIN
  SELECT benefit_case_id, tenant_id, currency
    INTO approval_case, approval_tenant, approval_currency
    FROM edir.benefit_approval WHERE benefit_approval_id=NEW.benefit_approval_id;

  IF approval_case IS NULL OR approval_case <> NEW.benefit_case_id OR approval_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'EDIR benefit fulfillment case/approval scope mismatch';
  END IF;
  IF NEW.fulfilled_amount IS NOT NULL AND approval_currency IS DISTINCT FROM NEW.currency THEN
    RAISE EXCEPTION 'EDIR benefit fulfillment currency must match approval currency';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_benefit_fulfillment_integrity
BEFORE INSERT OR UPDATE ON edir.benefit_fulfillment
FOR EACH ROW EXECUTE FUNCTION edir.check_benefit_fulfillment_integrity();

CREATE OR REPLACE FUNCTION equb.check_contribution_schedule_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE pt uuid; pc uuid; ct uuid;
BEGIN
  SELECT tenant_id, equb_cycle_id INTO pt, pc
    FROM equb.cycle_participation WHERE cycle_participation_id=NEW.cycle_participation_id;
  SELECT tenant_id INTO ct FROM equb.cycle WHERE equb_cycle_id=NEW.equb_cycle_id;
  IF pt IS NULL OR ct IS NULL OR pt <> NEW.tenant_id OR ct <> NEW.tenant_id OR pc <> NEW.equb_cycle_id THEN
    RAISE EXCEPTION 'EQUB contribution schedule participation/cycle scope mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_contribution_schedule_scope
BEFORE INSERT OR UPDATE ON equb.contribution_schedule_item
FOR EACH ROW EXECUTE FUNCTION equb.check_contribution_schedule_scope();

CREATE OR REPLACE FUNCTION equb.check_session_participation_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE st uuid; sc uuid; pt uuid; pc uuid;
BEGIN
  SELECT tenant_id, equb_cycle_id INTO st, sc FROM equb.session WHERE equb_session_id=NEW.equb_session_id;
  SELECT tenant_id, equb_cycle_id INTO pt, pc FROM equb.cycle_participation WHERE cycle_participation_id=NEW.cycle_participation_id;
  IF st IS NULL OR pt IS NULL OR st <> NEW.tenant_id OR pt <> NEW.tenant_id OR sc <> pc THEN
    RAISE EXCEPTION 'EQUB session/participation scope mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_attendance_scope
BEFORE INSERT OR UPDATE ON equb.attendance
FOR EACH ROW EXECUTE FUNCTION equb.check_session_participation_scope();
CREATE TRIGGER trg_equb_hospitality_scope
BEFORE INSERT OR UPDATE ON equb.hospitality_contribution
FOR EACH ROW EXECUTE FUNCTION equb.check_session_participation_scope();

CREATE OR REPLACE FUNCTION equb.check_selection_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE ct uuid; st uuid; sc uuid; pt uuid; pc uuid;
BEGIN
  SELECT tenant_id INTO ct FROM equb.cycle WHERE equb_cycle_id=NEW.equb_cycle_id;
  SELECT tenant_id, equb_cycle_id INTO pt, pc
    FROM equb.cycle_participation WHERE cycle_participation_id=NEW.selected_participation_id;

  IF NEW.equb_session_id IS NOT NULL THEN
    SELECT tenant_id, equb_cycle_id INTO st, sc FROM equb.session WHERE equb_session_id=NEW.equb_session_id;
  ELSE
    st := NEW.tenant_id; sc := NEW.equb_cycle_id;
  END IF;

  IF ct IS NULL OR pt IS NULL OR ct <> NEW.tenant_id OR pt <> NEW.tenant_id
     OR st <> NEW.tenant_id OR pc <> NEW.equb_cycle_id OR sc <> NEW.equb_cycle_id THEN
    RAISE EXCEPTION 'EQUB selection cycle/session/participation scope mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_selection_scope
BEFORE INSERT OR UPDATE ON equb.selection_result
FOR EACH ROW EXECUTE FUNCTION equb.check_selection_scope();

CREATE OR REPLACE FUNCTION equb.check_turn_assignment_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE pt uuid; pc uuid; st uuid; sc uuid; sp uuid;
BEGIN
  SELECT tenant_id, equb_cycle_id INTO pt, pc
    FROM equb.cycle_participation WHERE cycle_participation_id=NEW.cycle_participation_id;
  IF pt IS NULL OR pt <> NEW.tenant_id OR pc <> NEW.equb_cycle_id THEN
    RAISE EXCEPTION 'EQUB turn assignment participation/cycle scope mismatch';
  END IF;

  IF NEW.selection_result_id IS NOT NULL THEN
    SELECT tenant_id, equb_cycle_id, selected_participation_id INTO st, sc, sp
      FROM equb.selection_result WHERE selection_result_id=NEW.selection_result_id;
    IF st IS NULL OR st <> NEW.tenant_id OR sc <> NEW.equb_cycle_id OR sp <> NEW.cycle_participation_id THEN
      RAISE EXCEPTION 'EQUB turn assignment selection scope mismatch';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_turn_assignment_scope
BEFORE INSERT OR UPDATE ON equb.turn_assignment
FOR EACH ROW EXECUTE FUNCTION equb.check_turn_assignment_scope();

CREATE OR REPLACE FUNCTION equb.check_payout_authorization_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE tt uuid; tc uuid; tp uuid;
BEGIN
  SELECT tenant_id, equb_cycle_id, cycle_participation_id INTO tt, tc, tp
    FROM equb.turn_assignment WHERE equb_turn_assignment_id=NEW.equb_turn_assignment_id;
  IF tt IS NULL OR tt <> NEW.tenant_id OR tc <> NEW.equb_cycle_id OR tp <> NEW.cycle_participation_id THEN
    RAISE EXCEPTION 'EQUB payout authorization turn/cycle/participation scope mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_payout_authorization_scope
BEFORE INSERT OR UPDATE ON equb.payout_authorization
FOR EACH ROW EXECUTE FUNCTION equb.check_payout_authorization_scope();

CREATE OR REPLACE FUNCTION equb.check_payout_fulfillment_scope_currency() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE at uuid; ac char(3);
BEGIN
  SELECT tenant_id, currency INTO at, ac
    FROM equb.payout_authorization WHERE payout_authorization_id=NEW.payout_authorization_id;
  IF at IS NULL OR at <> NEW.tenant_id THEN
    RAISE EXCEPTION 'EQUB payout fulfillment tenant mismatch';
  END IF;
  IF ac IS DISTINCT FROM NEW.currency THEN
    RAISE EXCEPTION 'EQUB payout fulfillment currency must match authorization currency';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_equb_payout_fulfillment_scope_currency
BEFORE INSERT OR UPDATE ON equb.payout_fulfillment
FOR EACH ROW EXECUTE FUNCTION equb.check_payout_fulfillment_scope_currency();

CREATE OR REPLACE FUNCTION finance.check_payment_allocation_scope_currency() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE p_tenant uuid; p_currency char(3); o_tenant uuid; o_domain text; o_currency char(3);
BEGIN
  SELECT tenant_id, currency INTO p_tenant, p_currency
    FROM finance.payment WHERE payment_id=NEW.payment_id;
  SELECT tenant_id, domain INTO o_tenant, o_domain
    FROM finance.obligation_identity WHERE obligation_identity_id=NEW.obligation_identity_id;

  IF p_tenant IS NULL OR o_tenant IS NULL OR p_tenant <> NEW.tenant_id OR o_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'Payment allocation payment/obligation tenant mismatch';
  END IF;

  IF o_domain='EDIR' THEN
    SELECT currency INTO o_currency
      FROM edir.contribution_obligation WHERE obligation_identity_id=NEW.obligation_identity_id;
  ELSIF o_domain='EQUB' THEN
    SELECT currency INTO o_currency
      FROM equb.contribution_schedule_item WHERE obligation_identity_id=NEW.obligation_identity_id;
  ELSE
    RAISE EXCEPTION 'Unknown obligation domain %', o_domain;
  END IF;

  -- The BEFORE trigger must distinguish an unresolved identity from a
  -- genuine currency mismatch; otherwise it masks the deferred
  -- obligation-resolution constraint trigger with a misleading error.
  IF o_currency IS NULL THEN
    RAISE EXCEPTION 'Obligation identity % does not resolve to its declared % obligation',
      NEW.obligation_identity_id, o_domain;
  END IF;

  IF p_currency IS DISTINCT FROM o_currency THEN
    RAISE EXCEPTION 'Payment currency must match allocated obligation currency';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_payment_allocation_scope_currency
BEFORE INSERT OR UPDATE ON finance.payment_allocation
FOR EACH ROW EXECUTE FUNCTION finance.check_payment_allocation_scope_currency();

CREATE OR REPLACE FUNCTION finance.check_payment_payer_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE p_tenant uuid;
BEGIN
  IF NEW.payer_person_id IS NULL THEN RETURN NEW; END IF;
  SELECT tenant_id INTO p_tenant FROM platform.person WHERE person_id=NEW.payer_person_id;
  IF p_tenant IS NULL OR p_tenant <> NEW.tenant_id THEN
    RAISE EXCEPTION 'Payment payer person tenant mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_payment_payer_scope
BEFORE INSERT OR UPDATE ON finance.payment
FOR EACH ROW EXECUTE FUNCTION finance.check_payment_payer_scope();

CREATE OR REPLACE FUNCTION audit.reject_trust_event_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Trust events are append-only; create a correction event instead of updating/deleting';
END $$;
CREATE TRIGGER trg_trust_event_no_update
BEFORE UPDATE ON audit.trust_event
FOR EACH ROW EXECUTE FUNCTION audit.reject_trust_event_mutation();
CREATE TRIGGER trg_trust_event_no_delete
BEFORE DELETE ON audit.trust_event
FOR EACH ROW EXECUTE FUNCTION audit.reject_trust_event_mutation();

-- =========================
-- UPDATED_AT TRIGGERS
-- =========================
CREATE TRIGGER trg_tenant_updated BEFORE UPDATE ON platform.tenant FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();
CREATE TRIGGER trg_person_updated BEFORE UPDATE ON platform.person FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();
CREATE TRIGGER trg_user_updated BEFORE UPDATE ON platform.user_account FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();
CREATE TRIGGER trg_edir_workspace_updated BEFORE UPDATE ON edir.workspace FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();
CREATE TRIGGER trg_edir_membership_updated BEFORE UPDATE ON edir.membership FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();
CREATE TRIGGER trg_equb_workspace_updated BEFORE UPDATE ON equb.workspace FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();
CREATE TRIGGER trg_equb_cycle_updated BEFORE UPDATE ON equb.cycle FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();
CREATE TRIGGER trg_notification_pref_updated BEFORE UPDATE ON comms.notification_preference FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();

-- =========================
-- TENANT RLS
-- Application connections must SET LOCAL app.tenant_id = '<tenant-uuid>' inside each transaction.
-- Platform administration should use a separately controlled privileged DB role/connection.
-- =========================
DO $$
DECLARE r record;
BEGIN
 FOR r IN
   SELECT n.nspname schema_name, c.relname table_name
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname='tenant_id' AND a.attnum>0 AND NOT a.attisdropped
   WHERE c.relkind='r' AND n.nspname IN ('platform','edir','equb','finance','comms','records','sync','audit')
     AND NOT (n.nspname='platform' AND c.relname='tenant')
 LOOP
   EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', r.schema_name, r.table_name);
   EXECUTE format('ALTER TABLE %I.%I FORCE ROW LEVEL SECURITY', r.schema_name, r.table_name);
   EXECUTE format('CREATE POLICY tenant_isolation ON %I.%I USING (tenant_id = app.current_tenant_id()) WITH CHECK (tenant_id = app.current_tenant_id())', r.schema_name, r.table_name);
 END LOOP;
END $$;

-- =========================
-- COMMENTS ON KEY PHYSICAL DECISIONS
-- =========================
COMMENT ON TABLE finance.obligation_identity IS 'Stable allocation target only. EDIR/EQUB business obligation semantics remain in domain tables.';
COMMENT ON TABLE finance.collection_reference IS 'Stable reconciliation target resolving to exactly one EDIR meeting or EQUB session.';
COMMENT ON TABLE equb.cycle_participation IS 'One row is one participation unit/payout entitlement. Same person may hold multiple rows where cycle rules allow.';
COMMENT ON TABLE equb.turn_assignment IS 'Authoritative payout turn assignment; distinct from the selection event that may have produced it.';
COMMENT ON TABLE edir.relationship IS 'Effective-dated pre-event family/dependent/relative relationship used for historical eligibility.';
COMMENT ON TABLE audit.trust_event IS 'Append-only material event integrity record; UPDATE/DELETE are rejected and corrections are represented as new events. Exact cryptographic chain algorithm may evolve without changing domain semantics.';

COMMIT;
