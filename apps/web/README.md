# BIQUEDIR web

Next.js application for authenticated platform, EDIR and EQUB workflows. The API owns authentication and business authorization; UI visibility never grants authority.

See [onboarding](../../docs/handover/ONBOARDING.md) for environment and database setup. From repository root, start the API with `pnpm dev:api`, then run `pnpm dev:web` in another terminal. Open `http://localhost:3001/login` with an explicitly provisioned account. No signup or tenant-provisioning UI is included.

Set `BIQUEDIR_API_ORIGIN` to the API origin, without a trailing slash, consistently at build and runtime. Configure the API's exact trusted web origin and retain CSRF checks. For a production frontend preview, run `pnpm build`, then `pnpm --filter @biquedir/web start`.

Verify with `pnpm --filter @biquedir/web typecheck`, `pnpm --filter @biquedir/web test`, and `pnpm build`. Run `pnpm verify:disposable` for composed database, authentication, authorization and domain regression coverage. Optional browser tests remain separate from the essential suite.
