-- Bylaw document system: shared across EDIR and EQUB products.
-- A bylaw document is a versioned collection of articles.
-- Amendments create a new version (DRAFT → ACTIVE); old versions become SUPERSEDED.

CREATE TABLE platform.bylaw_document (
  bylaw_document_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         UUID NOT NULL REFERENCES platform.tenant(tenant_id),
  product           TEXT NOT NULL CHECK (product IN ('EDIR', 'EQUB')),
  workspace_id      UUID NOT NULL,
  title             TEXT NOT NULL,
  active_version_id UUID,
  created_by_user_id UUID NOT NULL REFERENCES platform.user_account(user_id),
  created_at        TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX uq_bylaw_document_workspace ON platform.bylaw_document(tenant_id, product, workspace_id);

CREATE TABLE platform.bylaw_version (
  bylaw_version_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bylaw_document_id UUID NOT NULL REFERENCES platform.bylaw_document(bylaw_document_id),
  tenant_id         UUID NOT NULL REFERENCES platform.tenant(tenant_id),
  version_number    INT NOT NULL,
  status            TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'ACTIVE', 'SUPERSEDED')),
  effective_from    DATE,
  approved_by       TEXT,
  amendment_note    TEXT,
  created_by_user_id UUID NOT NULL REFERENCES platform.user_account(user_id),
  ratified_by_user_id UUID REFERENCES platform.user_account(user_id),
  created_at        TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  ratified_at       TIMESTAMPTZ(6)
);

CREATE UNIQUE INDEX uq_bylaw_version_number ON platform.bylaw_version(bylaw_document_id, version_number);
CREATE INDEX ix_bylaw_version_document ON platform.bylaw_version(bylaw_document_id, status);

CREATE TABLE platform.bylaw_article (
  bylaw_article_id  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bylaw_version_id  UUID NOT NULL REFERENCES platform.bylaw_version(bylaw_version_id),
  tenant_id         UUID NOT NULL REFERENCES platform.tenant(tenant_id),
  article_number    TEXT NOT NULL,
  title             TEXT NOT NULL,
  body              TEXT NOT NULL DEFAULT '',
  sort_order        INT NOT NULL DEFAULT 0,
  created_at        TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

CREATE INDEX ix_bylaw_article_version ON platform.bylaw_article(bylaw_version_id, sort_order);

ALTER TABLE platform.bylaw_document
  ADD CONSTRAINT fk_bylaw_document_active_version
  FOREIGN KEY (active_version_id) REFERENCES platform.bylaw_version(bylaw_version_id);

-- RLS
ALTER TABLE platform.bylaw_document ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.bylaw_version ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.bylaw_article ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON platform.bylaw_document
  USING (tenant_id::text = current_setting('app.tenant_id', true));
CREATE POLICY tenant_isolation ON platform.bylaw_version
  USING (tenant_id::text = current_setting('app.tenant_id', true));
CREATE POLICY tenant_isolation ON platform.bylaw_article
  USING (tenant_id::text = current_setting('app.tenant_id', true));

GRANT SELECT, INSERT, UPDATE, DELETE ON platform.bylaw_document TO biquedir_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON platform.bylaw_version TO biquedir_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON platform.bylaw_article TO biquedir_app;
