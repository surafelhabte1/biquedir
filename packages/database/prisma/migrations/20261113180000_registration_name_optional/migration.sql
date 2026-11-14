-- Make administrator_name optional on registration requests.
-- The public registration form now collects only the phone number;
-- the administrator's name is filled in by the user after credential setup.
ALTER TABLE platform.registration_request
  ALTER COLUMN administrator_name DROP NOT NULL;
