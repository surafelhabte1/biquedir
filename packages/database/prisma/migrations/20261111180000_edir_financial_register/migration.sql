BEGIN;

CREATE TABLE edir.financial_entry (
  entry_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  edir_workspace_id uuid NOT NULL,
  direction varchar(10) NOT NULL CHECK (direction IN ('INCOME', 'EXPENSE')),
  category varchar(40) NOT NULL,
  description varchar(500) NOT NULL,
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  occurred_at timestamptz NOT NULL,
  reference varchar(200),
  recorded_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT financial_entry_workspace_fkey
    FOREIGN KEY (tenant_id, edir_workspace_id)
    REFERENCES edir.workspace (tenant_id, edir_workspace_id) ON DELETE CASCADE
);

CREATE INDEX ix_edir_financial_entry_register
  ON edir.financial_entry (tenant_id, edir_workspace_id, direction, occurred_at DESC);

ALTER TABLE edir.financial_entry ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON edir.financial_entry
  USING (tenant_id = app.current_tenant_id())
  WITH CHECK (tenant_id = app.current_tenant_id());

GRANT SELECT, INSERT, UPDATE, DELETE ON edir.financial_entry TO biquedir_app;

COMMIT;
