# BIQUEDIR web

Next.js application for authenticated platform, EDIR and EQUB workflows. The API owns authentication and business authorization; UI visibility never grants authority.

See [onboarding](../../docs/handover/ONBOARDING.md) for environment and database setup. The repository-root `.env` is the single source of local configuration. Set `API_PORT`, `WEB_PORT`, `API_ORIGIN`, and `WEB_ORIGIN` there, then start the API with `pnpm dev:api` and the web app with `pnpm dev:web` in separate terminals. No signup or tenant-provisioning UI is included.

`API_ORIGIN` must be the API origin without a trailing slash and must be available at build and runtime. `WEB_ORIGIN` must exactly match the trusted web origin used by the API. For a production frontend preview, run `pnpm build`, then `pnpm start:web`.

Verify with `pnpm --filter @biquedir/web typecheck`, `pnpm --filter @biquedir/web test`, and `pnpm build`. Run `pnpm verify:disposable` for composed database, authentication, authorization and domain regression coverage. Optional browser tests remain separate from the essential suite.
