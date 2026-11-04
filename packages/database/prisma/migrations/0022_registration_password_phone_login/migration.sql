BEGIN;

ALTER TABLE platform.registration_request
  ADD COLUMN password_hash text,
  ALTER COLUMN contact_email DROP NOT NULL;

ALTER TABLE auth.user
  ADD COLUMN username text,
  ADD COLUMN display_username text;

CREATE UNIQUE INDEX auth_user_username_key ON auth.user (username);

COMMIT;
