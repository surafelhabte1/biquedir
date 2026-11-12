-- Grant permissions on edir.custom_setting to biquedir_app (missing from original migration).
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE edir.custom_setting TO biquedir_app;

-- Enable RLS (also missing from original migration).
ALTER TABLE edir.custom_setting ENABLE ROW LEVEL SECURITY;
ALTER TABLE edir.custom_setting FORCE ROW LEVEL SECURITY;

-- Create tenant isolation policy (skip if it already exists from baseline loop).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'edir' AND tablename = 'custom_setting' AND policyname = 'tenant_isolation'
  ) THEN
    EXECUTE 'CREATE POLICY tenant_isolation ON edir.custom_setting
      USING (tenant_id = app.current_tenant_id())
      WITH CHECK (tenant_id = app.current_tenant_id())';
  END IF;
END $$;
