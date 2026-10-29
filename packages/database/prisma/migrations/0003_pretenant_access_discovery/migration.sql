-- Pre-tenant identity isolation only. Eligibility remains application-owned.
-- No SECURITY DEFINER, RLS bypass, mutation policy, or tenant authority.
CREATE FUNCTION app.current_platform_user_id() RETURNS uuid
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE context_value text;
BEGIN
  context_value := NULLIF(current_setting('app.platform_user_id', true), '');
  IF context_value IS NULL THEN RETURN NULL; END IF;
  BEGIN
    RETURN context_value::uuid;
  EXCEPTION WHEN invalid_text_representation THEN
    RETURN NULL;
  END;
END;
$$;

REVOKE ALL ON FUNCTION app.current_platform_user_id() FROM PUBLIC;
GRANT USAGE ON SCHEMA app TO biquedir_app;
GRANT EXECUTE ON FUNCTION app.current_platform_user_id() TO biquedir_app;

CREATE POLICY platform_user_discovery ON platform.tenant_access
FOR SELECT TO biquedir_app
USING (
  app.current_tenant_id() IS NULL
  AND user_id = app.current_platform_user_id()
);
