-- Profile photos. A photo belongs to the person's account, so it is the same in every
-- organization they belong to. Officers may set one when they register a member; a
-- member asks for a new one and an officer of one of their EDIRs approves it.
BEGIN;

ALTER TABLE platform.user_account
  ADD COLUMN profile_photo_key text,
  ADD COLUMN profile_photo_media_type varchar(40),
  ADD COLUMN profile_photo_updated_at timestamptz(6);

CREATE TABLE platform.profile_photo_request (
  request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES platform.user_account(user_id),
  object_key text NOT NULL,
  media_type varchar(40) NOT NULL CHECK (media_type IN ('image/jpeg', 'image/png', 'image/webp')),
  byte_size integer NOT NULL CHECK (byte_size > 0),
  status varchar(12) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  submitted_at timestamptz(6) NOT NULL DEFAULT now(),
  reviewed_at timestamptz(6),
  reviewed_by_user_id uuid REFERENCES platform.user_account(user_id),
  reviewed_tenant_id uuid REFERENCES platform.tenant(tenant_id),
  review_note varchar(500),
  CONSTRAINT ck_profile_photo_request_review CHECK (
    (status IN ('PENDING', 'CANCELLED') AND reviewed_by_user_id IS NULL)
    OR (status IN ('APPROVED', 'REJECTED') AND reviewed_at IS NOT NULL AND reviewed_by_user_id IS NOT NULL AND reviewed_tenant_id IS NOT NULL)
  )
);

-- One open request per person.
CREATE UNIQUE INDEX uq_profile_photo_request_pending
  ON platform.profile_photo_request(user_id) WHERE status = 'PENDING';
CREATE INDEX ix_profile_photo_request_user
  ON platform.profile_photo_request(user_id, submitted_at DESC);

-- A request is visible exactly when its person's account is: the account's own read
-- policy (self, or someone in the organization being acted on) decides.
ALTER TABLE platform.profile_photo_request ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.profile_photo_request FORCE ROW LEVEL SECURITY;
CREATE POLICY profile_photo_request_read ON platform.profile_photo_request
  FOR SELECT TO biquedir_app
  USING (EXISTS (SELECT 1 FROM platform.user_account ua WHERE ua.user_id = platform.profile_photo_request.user_id));
CREATE POLICY profile_photo_request_write ON platform.profile_photo_request
  FOR ALL TO biquedir_app
  USING (EXISTS (SELECT 1 FROM platform.user_account ua WHERE ua.user_id = platform.profile_photo_request.user_id))
  WITH CHECK (EXISTS (SELECT 1 FROM platform.user_account ua WHERE ua.user_id = platform.profile_photo_request.user_id));
GRANT SELECT, INSERT, UPDATE ON TABLE platform.profile_photo_request TO biquedir_app;

COMMIT;
