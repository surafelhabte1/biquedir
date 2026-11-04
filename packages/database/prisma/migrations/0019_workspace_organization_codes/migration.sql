BEGIN;

ALTER TABLE edir.workspace
  ADD COLUMN organization_code text;
ALTER TABLE equb.workspace
  ADD COLUMN organization_code text;

CREATE UNIQUE INDEX uq_edir_workspace_organization_code
  ON edir.workspace (organization_code);
CREATE UNIQUE INDEX uq_equb_workspace_organization_code
  ON equb.workspace (organization_code);

CREATE SEQUENCE platform.edir_workspace_organization_code_seq
  AS bigint START WITH 1 INCREMENT BY 1 NO CYCLE;
CREATE SEQUENCE platform.equb_workspace_organization_code_seq
  AS bigint START WITH 1 INCREMENT BY 1 NO CYCLE;

GRANT USAGE, SELECT ON SEQUENCE
  platform.edir_workspace_organization_code_seq,
  platform.equb_workspace_organization_code_seq
  TO biquedir_app;

COMMIT;
