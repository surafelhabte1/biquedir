INSERT INTO platform.tenant
    (tenant_id, tenant_code, name)
VALUES
(
    '79000000-0000-4000-8000-000000000010',
    'STAGE228-A',
    'Stage 22.8 Tenant A'
),
(
    '79000000-0000-4000-8000-000000000020',
    'STAGE228-B',
    'Stage 22.8 Tenant B'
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
    '79000000-0000-4000-8000-000000000301',
    :'auth_user_id',
    'stage22-8b-auth-proof@biquedir.test',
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
    '79000000-0000-4000-8000-000000000101',
    '79000000-0000-4000-8000-000000000301',
    '79000000-0000-4000-8000-000000000010',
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
    '79000000-0000-4000-8000-000000000201',
    '79000000-0000-4000-8000-000000000010',
    'EDIR',
    true,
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
    '79000000-0000-4000-8000-000000000701',
    'EDIR_MEMBER_READ',
    'Stage 22.8 full-chain read verification'
),
(
    '79000000-0000-4000-8000-000000000702',
    'EDIR_MEMBER_DELETE',
    'Stage 22.8 missing-permission verification'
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
    '79000000-0000-4000-8000-000000000401',
    'TENANT',
    '79000000-0000-4000-8000-000000000010',
    'STAGE228_READER',
    'Stage 22.8 Reader',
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
    '79000000-0000-4000-8000-000000000401',
    '79000000-0000-4000-8000-000000000701'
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
    '79000000-0000-4000-8000-000000000501',
    '79000000-0000-4000-8000-000000000301',
    '79000000-0000-4000-8000-000000000401',
    '79000000-0000-4000-8000-000000000101',
    '79000000-0000-4000-8000-000000000010',
    'EDIR',
    NULL,
    NULL,
    now() - interval '1 hour'
);
