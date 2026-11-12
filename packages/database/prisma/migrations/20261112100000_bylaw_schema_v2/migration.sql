-- Add preamble (rich text JSON) to bylaw_version.
-- Change article body from TEXT to JSONB for Lexical editor state.
-- Remove approved_by (no longer needed).
-- Remove draft/ratify workflow columns — every save creates a new active version.

ALTER TABLE platform.bylaw_version
  ADD COLUMN preamble JSONB;

ALTER TABLE platform.bylaw_version
  DROP COLUMN IF EXISTS approved_by;

ALTER TABLE platform.bylaw_version
  DROP COLUMN IF EXISTS ratified_by_user_id;

ALTER TABLE platform.bylaw_version
  DROP COLUMN IF EXISTS ratified_at;

ALTER TABLE platform.bylaw_version
  DROP COLUMN IF EXISTS amendment_note;

-- Change body from TEXT to JSONB
ALTER TABLE platform.bylaw_article ALTER COLUMN body DROP DEFAULT;

ALTER TABLE platform.bylaw_article
  ALTER COLUMN body SET DATA TYPE JSONB USING
    CASE WHEN body = '' THEN '{}'::jsonb
         ELSE jsonb_build_object('plainText', body)
    END;

ALTER TABLE platform.bylaw_article
  ALTER COLUMN body SET DEFAULT '{}'::jsonb;

-- Remove the DRAFT/ACTIVE/SUPERSEDED constraint, replace with just ACTIVE/SUPERSEDED
ALTER TABLE platform.bylaw_version DROP CONSTRAINT IF EXISTS bylaw_version_status_check;
ALTER TABLE platform.bylaw_version ADD CONSTRAINT bylaw_version_status_check CHECK (status IN ('ACTIVE', 'SUPERSEDED'));
ALTER TABLE platform.bylaw_version ALTER COLUMN status SET DEFAULT 'ACTIVE';
