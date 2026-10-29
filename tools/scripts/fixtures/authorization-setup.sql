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

INSERT INTO auth.user
    (id, name, email, email_verified, created_at, updated_at)
VALUES
(
    '78000000-0000-4000-8000-000000000001',
    'Stage 22.7 User',
    'stage227@biquedir.test',
    true,
    now(),
    now()
);

INSERT INTO platform.tenant
    (tenant_id, tenant_code, name)
VALUES
(
    '78000000-0000-4000-8000-000000000010',
    'STAGE227-A',
    'Stage 22.7 Tenant A'
),
(
    '78000000-0000-4000-8000-000000000020',
    'STAGE227-B',
    'Stage 22.7 Tenant B'
);

INSERT INTO platform.user_account
(
    user_id,
    auth_user_id,
    login_identifier,
    account_status
)
VALUES
(
    '78000000-0000-4000-8000-000000000301',
    '78000000-0000-4000-8000-000000000001',
    'stage227@biquedir.test',
    'ACTIVE'
);

INSERT INTO platform.tenant_access
(
    tenant_access_id,
    user_id,
    tenant_id,
    access_status,
    effective_from
)
VALUES
(
    '78000000-0000-4000-8000-000000000101',
    '78000000-0000-4000-8000-000000000301',
    '78000000-0000-4000-8000-000000000010',
    'ACTIVE',
    now() - interval '1 hour'
);

INSERT INTO platform.tenant_product_access
(
    tenant_product_access_id,
    tenant_id,
    product_code,
    enabled,
    effective_from
)
VALUES
(
    '78000000-0000-4000-8000-000000000201',
    '78000000-0000-4000-8000-000000000010',
    'EDIR',
    true,
    now() - interval '1 hour'
),
(
    '78000000-0000-4000-8000-000000000202',
    '78000000-0000-4000-8000-000000000010',
    'EQUB',
    false,
    now() - interval '1 hour'
);

INSERT INTO platform.permission
(
    permission_id,
    permission_code,
    description
)
VALUES
(
    '78000000-0000-4000-8000-000000000701',
    'EDIR_MEMBER_READ',
    'Stage 22.7 read verification'
),
(
    '78000000-0000-4000-8000-000000000702',
    'EDIR_MEMBER_DELETE',
    'Stage 22.7 missing permission verification'
),
(
    '78000000-0000-4000-8000-000000000703',
    'EDIR_MEMBER_RESOURCE',
    'Stage 22.7 resource type verification'
),
(
    '78000000-0000-4000-8000-000000000704',
    'EDIR_MEMBER_EXACT',
    'Stage 22.7 exact resource verification'
);

INSERT INTO platform.role
(
    role_id,
    owner_scope,
    tenant_id,
    role_code,
    name,
    domain_scope,
    status
)
VALUES
(
    '78000000-0000-4000-8000-000000000401',
    'TENANT',
    '78000000-0000-4000-8000-000000000010',
    'STAGE227_READER',
    'Stage 22.7 Reader',
    'EDIR',
    'ACTIVE'
),
(
    '78000000-0000-4000-8000-000000000402',
    'TENANT',
    '78000000-0000-4000-8000-000000000010',
    'STAGE227_TYPE',
    'Stage 22.7 Type Resource',
    'EDIR',
    'ACTIVE'
),
(
    '78000000-0000-4000-8000-000000000403',
    'TENANT',
    '78000000-0000-4000-8000-000000000010',
    'STAGE227_EXACT',
    'Stage 22.7 Exact Resource',
    'EDIR',
    'ACTIVE'
);

INSERT INTO platform.role_permission
(
    role_id,
    permission_id
)
VALUES
(
    '78000000-0000-4000-8000-000000000401',
    '78000000-0000-4000-8000-000000000701'
),
(
    '78000000-0000-4000-8000-000000000402',
    '78000000-0000-4000-8000-000000000703'
),
(
    '78000000-0000-4000-8000-000000000403',
    '78000000-0000-4000-8000-000000000704'
);

INSERT INTO platform.role_assignment
(
    role_assignment_id,
    user_id,
    role_id,
    tenant_access_id,
    tenant_id,
    domain_scope,
    resource_type,
    resource_id,
    effective_from
)
VALUES
(
    '78000000-0000-4000-8000-000000000501',
    '78000000-0000-4000-8000-000000000301',
    '78000000-0000-4000-8000-000000000401',
    '78000000-0000-4000-8000-000000000101',
    '78000000-0000-4000-8000-000000000010',
    'EDIR',
    NULL,
    NULL,
    now() - interval '1 hour'
),
(
    '78000000-0000-4000-8000-000000000502',
    '78000000-0000-4000-8000-000000000301',
    '78000000-0000-4000-8000-000000000402',
    '78000000-0000-4000-8000-000000000101',
    '78000000-0000-4000-8000-000000000010',
    'EDIR',
    'EDIR_WORKSPACE',
    NULL,
    now() - interval '1 hour'
),
(
    '78000000-0000-4000-8000-000000000503',
    '78000000-0000-4000-8000-000000000301',
    '78000000-0000-4000-8000-000000000403',
    '78000000-0000-4000-8000-000000000101',
    '78000000-0000-4000-8000-000000000010',
    'EDIR',
    'EDIR_WORKSPACE',
    '78000000-0000-4000-8000-000000000601',
    now() - interval '1 hour'
);
