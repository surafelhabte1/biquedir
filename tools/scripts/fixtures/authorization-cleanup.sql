DELETE FROM platform.role_assignment
WHERE role_assignment_id::text LIKE '78000000-%';

DELETE FROM platform.role_permission
WHERE role_id::text LIKE '78000000-%';

DELETE FROM platform.permission
WHERE permission_id::text LIKE '78000000-%';

DELETE FROM platform.role
WHERE role_id::text LIKE '78000000-%';

DELETE FROM platform.tenant_product_access
WHERE tenant_product_access_id::text LIKE '78000000-%';

DELETE FROM platform.tenant_access
WHERE tenant_access_id::text LIKE '78000000-%';

DELETE FROM platform.user_account
WHERE user_id::text LIKE '78000000-%';

DELETE FROM auth.user
WHERE id::text LIKE '78000000-%';

DELETE FROM platform.tenant
WHERE tenant_id::text LIKE '78000000-%';

DO $$
DECLARE
    residue bigint;
BEGIN
    SELECT
        (SELECT COUNT(*) FROM platform.role_assignment
         WHERE role_assignment_id::text LIKE '78000000-%')
      + (SELECT COUNT(*) FROM platform.role
         WHERE role_id::text LIKE '78000000-%')
      + (SELECT COUNT(*) FROM platform.permission
         WHERE permission_id::text LIKE '78000000-%')
      + (SELECT COUNT(*) FROM platform.tenant_product_access
         WHERE tenant_product_access_id::text LIKE '78000000-%')
      + (SELECT COUNT(*) FROM platform.tenant_access
         WHERE tenant_access_id::text LIKE '78000000-%')
      + (SELECT COUNT(*) FROM platform.user_account
         WHERE user_id::text LIKE '78000000-%')
      + (SELECT COUNT(*) FROM auth.user
         WHERE id::text LIKE '78000000-%')
      + (SELECT COUNT(*) FROM platform.tenant
         WHERE tenant_id::text LIKE '78000000-%')
    INTO residue;

    IF residue <> 0 THEN
        RAISE EXCEPTION
            'Stage 22.7 residue detected: %',
            residue;
    END IF;

    RAISE NOTICE
        'Stage 22.7 zero residue confirmed';
END
$$;
