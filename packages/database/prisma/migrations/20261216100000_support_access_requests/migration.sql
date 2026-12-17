-- Support access: a platform administrator asks an EDIR or EQUB for time-limited access,
-- and one of its officers approves or rejects the request. The case is the request and
-- its decision; the grant records the access actually given (tenant access and role
-- assignment ids, in scope_json) and when it ended.
ALTER TABLE platform.support_case
  ADD COLUMN product_code text,
  ADD COLUMN workspace_id uuid,
  ADD COLUMN access_level text,
  ADD COLUMN duration_days integer,
  ADD COLUMN reviewed_by_user_id uuid REFERENCES platform.user_account(user_id),
  ADD COLUMN reviewed_at timestamptz,
  ADD COLUMN review_note text;

ALTER TABLE platform.support_case
  ADD CONSTRAINT support_case_product_code_check CHECK (product_code IS NULL OR product_code IN ('EDIR','EQUB')),
  ADD CONSTRAINT support_case_access_level_check CHECK (access_level IS NULL OR access_level IN ('VIEW_ONLY','VIEW_AND_EDIT')),
  ADD CONSTRAINT support_case_duration_days_check CHECK (duration_days IS NULL OR duration_days BETWEEN 1 AND 7),
  ADD CONSTRAINT support_case_status_check CHECK (status IN ('PENDING','REJECTED','CANCELLED','ACTIVE','ENDED'));

-- One open request per workspace at a time.
CREATE UNIQUE INDEX uq_support_case_pending_workspace
  ON platform.support_case(tenant_id, workspace_id) WHERE status = 'PENDING';
CREATE INDEX ix_support_case_tenant_workspace ON platform.support_case(tenant_id, workspace_id, opened_at DESC);
CREATE INDEX ix_support_access_grant_operator ON platform.support_access_grant(tenant_id, operator_user_id, expires_at) WHERE revoked_at IS NULL;
