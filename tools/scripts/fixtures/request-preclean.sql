DELETE FROM platform.role_assignment
WHERE role_assignment_id::text LIKE '79000000-%';

DELETE FROM platform.role_permission
WHERE role_id::text LIKE '79000000-%';

DELETE FROM platform.permission
WHERE permission_id::text LIKE '79000000-%';

DELETE FROM platform.role
WHERE role_id::text LIKE '79000000-%';

DELETE FROM platform.tenant_product_access
WHERE tenant_product_access_id::text LIKE '79000000-%';

DELETE FROM platform.tenant_access
WHERE tenant_access_id::text LIKE '79000000-%';

DELETE FROM platform.user_account
WHERE user_id::text LIKE '79000000-%';

DELETE FROM auth.session
WHERE user_id::text LIKE '79000000-%';

DELETE FROM auth.account
WHERE user_id::text LIKE '79000000-%';

DELETE FROM auth.verification
WHERE identifier = 'stage22-8b-auth-proof@biquedir.test';

DELETE FROM auth.user
WHERE email = 'stage22-8b-auth-proof@biquedir.test';

DELETE FROM platform.tenant
WHERE tenant_id::text LIKE '79000000-%';
