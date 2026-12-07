BEGIN;

CREATE TABLE platform.notification_template (
  template_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_code varchar(100) NOT NULL UNIQUE,
  name varchar(140) NOT NULL,
  category varchar(40) NOT NULL,
  channels jsonb NOT NULL DEFAULT '["SMS","IN_APP"]'::jsonb CHECK (jsonb_typeof(channels) = 'array'),
  variables jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(variables) = 'array'),
  example_values jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(example_values) = 'object'),
  translations jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(translations) = 'object'),
  is_active boolean NOT NULL DEFAULT true,
  is_system boolean NOT NULL DEFAULT true,
  updated_by_user_id uuid,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);

CREATE INDEX ix_platform_notification_template_category
  ON platform.notification_template(category, is_active);

ALTER TABLE platform.notification_template ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform.notification_template FORCE ROW LEVEL SECURITY;
CREATE POLICY platform_notification_template_catalog_read ON platform.notification_template
  FOR SELECT TO biquedir_app USING (true);
CREATE POLICY platform_notification_template_catalog_write ON platform.notification_template
  FOR INSERT TO biquedir_app WITH CHECK (app.current_tenant_id() IS NULL);
CREATE POLICY platform_notification_template_catalog_update ON platform.notification_template
  FOR UPDATE TO biquedir_app
  USING (app.current_tenant_id() IS NULL)
  WITH CHECK (app.current_tenant_id() IS NULL);

GRANT SELECT, INSERT, UPDATE ON TABLE platform.notification_template TO biquedir_app;

COMMIT;
