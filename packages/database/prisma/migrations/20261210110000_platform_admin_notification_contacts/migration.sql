BEGIN;

-- Expose only active platform administrators' normalized phone contacts to the
-- SMS queue. The security-definer function keeps platform user rows behind RLS.
CREATE OR REPLACE FUNCTION platform.platform_admin_contacts()
RETURNS TABLE(user_id uuid, phone text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO pg_catalog, platform
AS $$
  SELECT DISTINCT ua.user_id, platform.normalize_phone(ua.phone) AS phone
    FROM platform.role_assignment ra
    JOIN platform.role r ON r.role_id = ra.role_id AND r.status = 'ACTIVE'
    JOIN platform.role_permission rp ON rp.role_id = r.role_id
    JOIN platform.permission p ON p.permission_id = rp.permission_id AND p.permission_code = 'PLATFORM_ACCESS'
    JOIN platform.user_account ua ON ua.user_id = ra.user_id AND ua.account_status = 'ACTIVE'
   WHERE ra.tenant_id IS NULL
     AND ra.tenant_access_id IS NULL
     AND ra.effective_from <= now()
     AND (ra.effective_to IS NULL OR ra.effective_to > now())
     AND platform.normalize_phone(ua.phone) IS NOT NULL
$$;

REVOKE ALL ON FUNCTION platform.platform_admin_contacts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION platform.platform_admin_contacts() TO biquedir_app;

COMMIT;
