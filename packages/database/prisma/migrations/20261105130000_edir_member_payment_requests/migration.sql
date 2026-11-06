BEGIN;
CREATE TABLE edir.contribution_payment_request (
  request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  edir_workspace_id uuid NOT NULL,
  edir_membership_id uuid NOT NULL,
  edir_obligation_id uuid NOT NULL,
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL DEFAULT 'ETB',
  payment_method text NOT NULL CHECK (payment_method IN ('CASH','BANK_TRANSFER','MOBILE_MONEY')),
  paid_at timestamptz(6) NOT NULL,
  external_reference varchar(200),
  member_note varchar(1000),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  submitted_at timestamptz(6) NOT NULL DEFAULT now(),
  reviewed_at timestamptz(6),
  reviewed_by_user_id uuid REFERENCES platform.user_account(user_id),
  review_note varchar(1000),
  CONSTRAINT fk_edir_payment_request_workspace FOREIGN KEY (tenant_id, edir_workspace_id)
    REFERENCES edir.workspace(tenant_id, edir_workspace_id) ON DELETE CASCADE,
  CONSTRAINT fk_edir_payment_request_membership FOREIGN KEY (edir_membership_id)
    REFERENCES edir.membership(edir_membership_id) ON DELETE CASCADE,
  CONSTRAINT fk_edir_payment_request_obligation FOREIGN KEY (edir_obligation_id)
    REFERENCES edir.contribution_obligation(edir_obligation_id) ON DELETE CASCADE,
  CONSTRAINT ck_edir_payment_request_review_state CHECK (
    (status = 'PENDING' AND reviewed_at IS NULL AND reviewed_by_user_id IS NULL)
    OR (status IN ('APPROVED','REJECTED') AND reviewed_at IS NOT NULL AND reviewed_by_user_id IS NOT NULL)
  )
);
CREATE INDEX ix_edir_payment_request_workspace_status
  ON edir.contribution_payment_request (tenant_id, edir_workspace_id, status, submitted_at DESC);
CREATE INDEX ix_edir_payment_request_member
  ON edir.contribution_payment_request (tenant_id, edir_membership_id, submitted_at DESC);
CREATE OR REPLACE FUNCTION edir.check_contribution_payment_request_scope() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE member_tenant uuid; member_workspace uuid; obligation_tenant uuid; obligation_workspace uuid; obligation_member uuid;
BEGIN
  SELECT tenant_id, edir_workspace_id INTO member_tenant, member_workspace
    FROM edir.membership WHERE edir_membership_id = NEW.edir_membership_id;
  SELECT tenant_id, edir_workspace_id, edir_membership_id INTO obligation_tenant, obligation_workspace, obligation_member
    FROM edir.contribution_obligation WHERE edir_obligation_id = NEW.edir_obligation_id;
  IF member_tenant IS NULL OR obligation_tenant IS NULL
     OR member_tenant <> NEW.tenant_id OR obligation_tenant <> NEW.tenant_id
     OR member_workspace <> NEW.edir_workspace_id OR obligation_workspace <> NEW.edir_workspace_id
     OR obligation_member <> NEW.edir_membership_id THEN
    RAISE EXCEPTION 'EDIR payment request member/obligation scope mismatch';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_edir_payment_request_scope
  BEFORE INSERT OR UPDATE OF tenant_id, edir_workspace_id, edir_membership_id, edir_obligation_id
  ON edir.contribution_payment_request FOR EACH ROW
  EXECUTE FUNCTION edir.check_contribution_payment_request_scope();
ALTER TABLE edir.contribution_payment_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.contribution_payment_request FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.contribution_payment_request
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE edir.contribution_payment_request TO biquedir_app;
COMMIT;
