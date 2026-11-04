BEGIN;

-- Keep sequences ahead of any codes that were written before this migration.
SELECT setval(
  'platform.edir_workspace_organization_code_seq',
  COALESCE((
    SELECT MAX(substring(organization_code FROM '^ED_([0-9]+)$')::bigint)
    FROM edir.workspace
    WHERE organization_code ~ '^ED_[0-9]+$'
  ), 0) + 1,
  false
);
SELECT setval(
  'platform.equb_workspace_organization_code_seq',
  COALESCE((
    SELECT MAX(substring(organization_code FROM '^EQ-([0-9]+)$')::bigint)
    FROM equb.workspace
    WHERE organization_code ~ '^EQ-[0-9]+$'
  ), 0) + 1,
  false
);

UPDATE edir.workspace
SET organization_code = 'ED_' || to_char(
  nextval('platform.edir_workspace_organization_code_seq'),
  'FM0000'
)
WHERE organization_code IS NULL;

UPDATE equb.workspace
SET organization_code = 'EQ-' || to_char(
  nextval('platform.equb_workspace_organization_code_seq'),
  'FM0000'
)
WHERE organization_code IS NULL;

ALTER TABLE edir.workspace
  ALTER COLUMN organization_code SET DEFAULT (
    'ED_' || to_char(nextval('platform.edir_workspace_organization_code_seq'), 'FM0000')
  ),
  ALTER COLUMN organization_code SET NOT NULL;
ALTER TABLE equb.workspace
  ALTER COLUMN organization_code SET DEFAULT (
    'EQ-' || to_char(nextval('platform.equb_workspace_organization_code_seq'), 'FM0000')
  ),
  ALTER COLUMN organization_code SET NOT NULL;

COMMIT;
