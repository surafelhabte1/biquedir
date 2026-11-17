-- The three name parts already say who someone is, so a separate display name was
-- a second place for the same fact to drift.
ALTER TABLE platform.user_account
  DROP COLUMN IF EXISTS display_name;

-- access_status already records whether a membership is live; member_status said
-- the same thing twice.
ALTER TABLE platform.tenant_access
  DROP COLUMN IF EXISTS member_status;
