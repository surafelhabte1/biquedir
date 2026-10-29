# @biquedir/auth

Shared authentication and authorization foundation for BIQUEDIR.

## Responsibility boundary

Better Auth is used for authentication infrastructure.

It may own:

- authentication users
- credentials/provider accounts
- sessions
- authentication verification artifacts

BIQUEDIR continues to own:

- PlatformUserAccount
- TenantAccess
- Person
- tenant membership
- product access
- roles
- permissions
- resource authorization
- support access
- business-domain authorization
- PostgreSQL tenant isolation

## Architectural rules

1. Authentication and authorization are separate concerns.
2. Better Auth must not become the BIQUEDIR tenancy model.
3. Better Auth organization/role/permission concepts must not replace BIQUEDIR platform authorization.
4. EDIR and EQUB authorization remain independent domain concerns.
5. Tenant-scoped database access must continue through BIQUEDIR's transaction-local RLS context.
6. Application code must not bypass the database package to establish tenant context.
7. Better Auth persistence models are introduced only through reviewed BIQUEDIR migrations.
8. Database models must not leak into shared application contracts.
9. Optional Better Auth plugins are enabled only when an approved requirement needs them.
10. Authentication success alone does not grant access to a BIQUEDIR tenant or product.

## Verification

Use `pnpm verify:disposable` from repository root for database-backed authentication, authorization and tenant-isolation regressions. See [onboarding](../../docs/handover/ONBOARDING.md) for isolated database prerequisites.
