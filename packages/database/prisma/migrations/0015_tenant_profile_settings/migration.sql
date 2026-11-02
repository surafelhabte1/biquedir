BEGIN;
ALTER TABLE platform.tenant
  ADD COLUMN description text,
  ADD COLUMN contact_information text;
COMMIT;
