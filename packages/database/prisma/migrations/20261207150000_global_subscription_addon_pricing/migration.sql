BEGIN;

CREATE TABLE platform.subscription_pricing_settings (
  setting_id integer PRIMARY KEY DEFAULT 1 CHECK (setting_id = 1),
  edir_additional_member_monthly_etb numeric(14,2) CHECK (edir_additional_member_monthly_etb IS NULL OR edir_additional_member_monthly_etb >= 0),
  edir_additional_member_yearly_etb numeric(14,2) CHECK (edir_additional_member_yearly_etb IS NULL OR edir_additional_member_yearly_etb >= 0),
  edir_additional_sms_price_etb numeric(14,4) CHECK (edir_additional_sms_price_etb IS NULL OR edir_additional_sms_price_etb >= 0),
  equb_additional_participant_etb numeric(14,2) CHECK (equb_additional_participant_etb IS NULL OR equb_additional_participant_etb >= 0),
  equb_additional_sms_price_etb numeric(14,4) CHECK (equb_additional_sms_price_etb IS NULL OR equb_additional_sms_price_etb >= 0),
  updated_by_user_id uuid,
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);

INSERT INTO platform.subscription_pricing_settings (
  setting_id, edir_additional_member_monthly_etb, edir_additional_member_yearly_etb,
  edir_additional_sms_price_etb, equb_additional_participant_etb, equb_additional_sms_price_etb
) VALUES (
  1,
  (SELECT additional_member_price_etb FROM platform.subscription_plan WHERE product_code='EDIR' AND billing_interval='MONTHLY' AND additional_member_price_etb IS NOT NULL ORDER BY updated_at DESC LIMIT 1),
  (SELECT additional_member_price_etb FROM platform.subscription_plan WHERE product_code='EDIR' AND billing_interval='YEARLY' AND additional_member_price_etb IS NOT NULL ORDER BY updated_at DESC LIMIT 1),
  (SELECT extra_sms_price_etb FROM platform.subscription_plan WHERE product_code='EDIR' AND extra_sms_price_etb IS NOT NULL ORDER BY updated_at DESC LIMIT 1),
  (SELECT additional_participant_price_etb FROM platform.subscription_plan WHERE product_code='EQUB' AND additional_participant_price_etb IS NOT NULL ORDER BY updated_at DESC LIMIT 1),
  (SELECT extra_sms_price_etb FROM platform.subscription_plan WHERE product_code='EQUB' AND extra_sms_price_etb IS NOT NULL ORDER BY updated_at DESC LIMIT 1)
);

ALTER TABLE platform.subscription_plan
  DROP CONSTRAINT IF EXISTS ck_subscription_plan_sms,
  DROP CONSTRAINT IF EXISTS ck_subscription_plan_addon_prices_nonnegative,
  DROP COLUMN IF EXISTS extra_sms_price_etb,
  DROP COLUMN IF EXISTS additional_member_price_etb,
  DROP COLUMN IF EXISTS additional_participant_price_etb;

ALTER TABLE platform.subscription_plan
  ADD CONSTRAINT ck_subscription_plan_sms CHECK (included_sms IS NULL OR included_sms >= 0);

ALTER TABLE platform.subscription_pricing_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.subscription_pricing_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY subscription_pricing_read ON platform.subscription_pricing_settings
  FOR SELECT TO biquedir_app USING (true);
CREATE POLICY subscription_pricing_insert ON platform.subscription_pricing_settings
  FOR INSERT TO biquedir_app WITH CHECK (app.current_tenant_id() IS NULL);
CREATE POLICY subscription_pricing_update ON platform.subscription_pricing_settings
  FOR UPDATE TO biquedir_app
  USING (app.current_tenant_id() IS NULL)
  WITH CHECK (app.current_tenant_id() IS NULL);
GRANT SELECT, INSERT, UPDATE ON TABLE platform.subscription_pricing_settings TO biquedir_app;

COMMIT;
