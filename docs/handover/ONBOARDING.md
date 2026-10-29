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

Copy `.env.example` to `.env` and `apps/web/.env.example` to `apps/web/.env.local` using your editor or file manager. Replace password placeholders and generate your own Better Auth secret:

```text
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

`DATABASE_URL` must use restricted role `biquedir_app`; `DIRECT_URL` is only for migration/schema administration. Configure API origin, trusted web origin and ports consistently. Default API: `http://localhost:3000`; web: `http://localhost:3001`. Set frontend `BIQUEDIR_API_ORIGIN` before building because Next.js rewrites are evaluated during build. Never commit local environment files, credentials, dependencies or generated output.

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

## Start the applications

In separate terminals at repository root:

```text
pnpm dev:api
pnpm dev:web
```

Open `http://localhost:3001/login`. Initial administrator, business identity, tenant access, product access and permission provisioning are explicit team setup tasks; authentication alone does not grant them. For a production frontend preview, run `pnpm build` followed by `pnpm --filter @biquedir/web start`.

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
