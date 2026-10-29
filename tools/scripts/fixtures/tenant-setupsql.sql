INSERT INTO auth.user
    (id, name, email, email_verified, created_at, updated_at)
VALUES
(
    '76000000-0000-4000-8000-000000000001',
    'Stage 22.6 Active',
    'stage226-active@biquedir.test',
    true,
    now(),
    now()
),
(
    '76000000-0000-4000-8000-000000000002',
    'Stage 22.6 Future',
    'stage226-future@biquedir.test',
    true,
    now(),
    now()
),
(
    '76000000-0000-4000-8000-000000000003',
    'Stage 22.6 Expired',
    'stage226-expired@biquedir.test',
    true,
    now(),
    now()
),
(
    '76000000-0000-4000-8000-000000000004',
    'Stage 22.6 Inactive Access',
    'stage226-inactive-access@biquedir.test',
    true,
    now(),
    now()
),
(
    '76000000-0000-4000-8000-000000000005',
    'Stage 22.6 Inactive Account',
    'stage226-inactive-account@biquedir.test',
    true,
    now(),
    now()
);

INSERT INTO platform.tenant
    (tenant_id, tenant_code, name)
VALUES
(
    '76000000-0000-4000-8000-000000000010',
    'STAGE226-A',
    'Stage 22.6 Tenant A'
),
(
    '76000000-0000-4000-8000-000000000020',
    'STAGE226-B',
    'Stage 22.6 Tenant B'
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
    '76000000-0000-4000-8000-000000000301',
    '76000000-0000-4000-8000-000000000001',
    'stage226-active@biquedir.test',
    'ACTIVE'
),
(
    '76000000-0000-4000-8000-000000000302',
    '76000000-0000-4000-8000-000000000002',
    'stage226-future@biquedir.test',
    'ACTIVE'
),
(
    '76000000-0000-4000-8000-000000000303',
    '76000000-0000-4000-8000-000000000003',
    'stage226-expired@biquedir.test',
    'ACTIVE'
),
(
    '76000000-0000-4000-8000-000000000304',
    '76000000-0000-4000-8000-000000000004',
    'stage226-inactive-access@biquedir.test',
    'ACTIVE'
),
(
    '76000000-0000-4000-8000-000000000305',
    '76000000-0000-4000-8000-000000000005',
    'stage226-inactive-account@biquedir.test',
    'INACTIVE'
);

INSERT INTO platform.tenant_access
    (
        tenant_access_id,
        user_id,
        tenant_id,
        access_status,
        effective_from,
        effective_to
    )
VALUES
(
    '76000000-0000-4000-8000-000000000101',
    '76000000-0000-4000-8000-000000000301',
    '76000000-0000-4000-8000-000000000010',
    'ACTIVE',
    now() - interval '1 hour',
    NULL
),
(
    '76000000-0000-4000-8000-000000000102',
    '76000000-0000-4000-8000-000000000302',
    '76000000-0000-4000-8000-000000000010',
    'ACTIVE',
    now() + interval '1 hour',
    NULL
),
(
    '76000000-0000-4000-8000-000000000103',
    '76000000-0000-4000-8000-000000000303',
    '76000000-0000-4000-8000-000000000010',
    'ACTIVE',
    now() - interval '2 hours',
    now() - interval '1 hour'
),
(
    '76000000-0000-4000-8000-000000000104',
    '76000000-0000-4000-8000-000000000304',
    '76000000-0000-4000-8000-000000000010',
    'INACTIVE',
    now() - interval '1 hour',
    NULL
),
(
    '76000000-0000-4000-8000-000000000105',
    '76000000-0000-4000-8000-000000000305',
    '76000000-0000-4000-8000-000000000010',
    'ACTIVE',
    now() - interval '1 hour',
    NULL
);

INSERT INTO platform.person
    (
        person_id,
        tenant_id,
        given_name
    )
VALUES
(
    '76000000-0000-4000-8000-000000000201',
    '76000000-0000-4000-8000-000000000010',
    'Tenant A Fixture'
),
(
    '76000000-0000-4000-8000-000000000202',
    '76000000-0000-4000-8000-000000000020',
    'Tenant B Fixture'
);
