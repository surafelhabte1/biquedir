# Developer onboarding

## Prerequisites

- Node.js 22 (validated with 22.17.0) and pnpm 11.15.0, as pinned in `package.json`.
- PostgreSQL 16. Docker is required for the disposable database verification suite; ordinary development can use a separately managed PostgreSQL instance.
- psql or a database administration client for manual database initialization.

Requirements are supplied separately in the SRS. Application startup does not create demo accounts or grant tenant/product permissions.

## Install and configure

```text
pnpm install --frozen-lockfile
```

Copy `.env.example` to `.env` using your editor or file manager. This root file configures both API and web; there is no separate web env file. Replace password placeholders and generate your own Better Auth secret:

```text
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

`DATABASE_URL` must use restricted role `biquedir_app`; `DIRECT_URL` is only for migration/schema administration. Configure `API_PORT`, `WEB_PORT`, `API_ORIGIN`, and `WEB_ORIGIN` consistently in the repository-root `.env` (see `.env.example`). Next.js rewrites use `API_ORIGIN` during build as well as runtime. Never commit local environment files, credentials, dependencies or generated output.

## Initialize a dedicated development database

Create a PostgreSQL database owned by the migration administrator, normally `biquedir`. Before applying migrations, create the runtime role with your own password using an administrative connection:

```sql
CREATE ROLE biquedir_app LOGIN PASSWORD 'YOUR_RUNTIME_PASSWORD'
  NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
```

The role must exist before migration 0003. With `DIRECT_URL` pointing to this dedicated database:

```text
pnpm db:generate
pnpm --filter @biquedir/database prisma:validate
pnpm db:deploy
```

Then apply required runtime privileges as administrator:

```text
psql -X -v ON_ERROR_STOP=1 -d YOUR_DEVELOPMENT_DATABASE -U biquedir -f infra/scripts/database/Provision-BiquedirAppRole.sql
```

Supply host/port and credentials through your database client's prompt or credential mechanism. The SQL uses psql's built-in `DBNAME` variable. Reapply provisioning after migrations add tables/sequences. Keep runtime and administrative credentials separate. Use the complete migration chain: Prisma schema alone does not replace RLS, triggers and SQL integrity controls. `pnpm db:migrate` authors new migrations and may require a separate shadow database; never reset a shared or original developer database.

## Seed the local demo

After migrations and runtime-role provisioning are complete, add `BIQUEDIR_SEED_DEFAULT_USER_PASSWORD` to the repository-root `.env` with a password chosen for this local environment. The seed also uses `BIQUEDIR_SEED_CHAIRPERSON_PASSWORD` when it needs to create the Chairperson login; choose a different password for that account. The platform admin email defaults to `platformAdmin@gmail.com`; optionally override it with `BIQUEDIR_SEED_DEFAULT_USER_EMAIL`. Set `BIQUEDIR_SEED_CHAIRPERSON_EMAIL` to choose the Chairperson account. The former `BIQUEDIR_SEED_TENANT_ADMIN_EMAIL` and `_PASSWORD` names remain accepted for compatibility. Existing Better Auth passwords are never changed by the seed. Do not put real passwords in tracked files or command history.

Run from the repository root:

```text
pnpm seed
```

The seed creates or links Better Auth logins and platform accounts, then provisions a `BIQUEDIR-LOCAL-DEMO` tenant with active EDIR/EQUB products, a platform admin role, a tenant admin role, a read-only demo role, EDIR and EQUB workspaces, registration/cycle configuration, and three sample people with membership and cycle-participation records. It uses `DATABASE_URL` for authentication and the administrative `DIRECT_URL` for platform identity and demo setup. Running it again leaves existing passwords unchanged and does not duplicate its seed records. It corrects the demo admin's legacy email-prefix placeholder identity to the configured sample-person identity; other conflicting or inactive records stop with an error. The platform admin receives platform entry authority plus read-only access to the demo tenant. `tenantAdmin@gmail.com` receives all EDIR/EQUB and shared-person permissions currently implemented for the demo tenant, but no platform authority. Ensure `DIRECT_URL` is restricted to this trusted setup operation and has the privileges required to write tenant-scoped records under row-level security. `pnpm seed:local-demo` is an explicit alias for `pnpm seed`.

## Start the applications

In separate terminals at repository root:

```text
pnpm dev:api
pnpm dev:web
```

Open the URL configured by `WEB_ORIGIN` (the example uses port 4002) and append `/login`. The local demo seed grants platform entry authority and read-only access to its demo tenant; authentication alone does not grant business access. Production administrator, business identity, tenant access, product access and permissions remain explicit team setup tasks. For a production frontend preview, run `pnpm build` followed by `pnpm start:web`.

The existing API launcher runs TypeScript through `tsx`, currently a development dependency. API `start` expects environment variables already loaded; the root `dev:api` command loads `.env`. Production packaging that prunes development dependencies requires a separate deployment arrangement.

## Verify

After Prisma generation:

```text
pnpm typecheck
pnpm --filter @biquedir/database typecheck:test
pnpm test
pnpm build
pnpm verify:disposable
```

The disposable suite creates a uniquely named `biquedir-handover-*` PostgreSQL 16 container on an automatically mapped loopback port, with random process-local credentials and database `biquedir_handover`. It creates the restricted role, applies all migrations, checks integrity/RLS, runs authentication/authorization, tenancy, Person, EDIR/EQUB and cross-domain regressions, and verifies API/frontend startup on ports 3210/3211. Keep those ports free. The container is stopped and retained afterward; interrupted runs may leave it running. Remove test containers only with appropriate approval. `verify:integration` is an internal guarded entry point for this isolated setup.

All required commands use Node.js/pnpm; PowerShell is not required. Optional Chromium/CDP browser tests remain under `apps/api/test/e2e`; set `BIQUEDIR_BROWSER_PATH` to an installed browser executable on Linux/macOS and use matching local services/configuration. They and the separate rendered-HTML harness are outside the essential suite. Native Linux/macOS execution, cache-cold installation and human/browser acceptance remain unverified; lint is not configured.
