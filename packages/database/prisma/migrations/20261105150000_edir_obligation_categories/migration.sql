BEGIN;
ALTER TABLE edir.contribution_obligation
  ADD COLUMN edir_obligation_batch_id uuid;
CREATE INDEX ix_edir_obligation_batch
  ON edir.contribution_obligation (tenant_id, edir_workspace_id, edir_obligation_batch_id);
COMMIT;
