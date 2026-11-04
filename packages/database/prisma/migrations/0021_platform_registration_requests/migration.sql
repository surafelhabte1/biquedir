BEGIN;

CREATE TABLE platform.registration_request (
  registration_request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_code text NOT NULL CHECK (product_code IN ('EDIR', 'EQUB')),
  workspace_name text NOT NULL CHECK (char_length(btrim(workspace_name)) BETWEEN 2 AND 200),
  description text CHECK (description IS NULL OR char_length(description) <= 1000),
  administrator_name text NOT NULL CHECK (char_length(btrim(administrator_name)) BETWEEN 2 AND 200),
  administrator_phone text NOT NULL CHECK (administrator_phone ~ '^(09|07)[0-9]{8}$|^\+251[79][0-9]{8}$'),
  contact_email text NOT NULL CHECK (char_length(contact_email) <= 254),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  review_notes text
);

CREATE INDEX ix_platform_registration_request_queue
  ON platform.registration_request (status, submitted_at DESC);

GRANT INSERT, SELECT ON TABLE platform.registration_request TO biquedir_app;

COMMIT;
