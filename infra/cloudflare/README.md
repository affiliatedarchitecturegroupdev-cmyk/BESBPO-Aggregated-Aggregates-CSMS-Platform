# Cloudflare environments

Three environments share one pipeline: `dev`, `staging`, `production`. Each gets its own D1 database, KV namespaces (API cache plus one session namespace per app), R2 bucket and three Workers (`csms-api-<env>`, `csms-web-<env>`, `csms-console-<env>`).

## Prerequisites

- `CLOUDFLARE_API_TOKEN` with `Workers Scripts:Edit`, `D1:Edit`, `Workers KV Storage:Edit`, `R2:Edit`, `Account Settings:Read`
- `CLOUDFLARE_ACCOUNT_ID`
- `SESSION_SECRET` — 32+ random bytes, different per environment

Add them as GitHub environment secrets for `dev`, `staging` and `production`, or export them locally.

## Create the resources

```bash
node infra/cloudflare/bootstrap.mjs --env all --dry-run   # show planned calls
node infra/cloudflare/bootstrap.mjs --env all             # create/reuse and write projects.json
```

The script matches resources by name, so reruns are safe. It writes `infra/cloudflare/projects.json` (gitignored) with the D1/KV/R2 ids and the `workers.dev` API URL.

## Deploy

```bash
node infra/cloudflare/deploy.mjs dev --dry-run
node infra/cloudflare/deploy.mjs dev
```

The deploy script renders per-environment Wrangler configs into `apps/*/.wrangler-deploy/<env>.jsonc`, applies D1 migrations remotely, builds the storefront and console with `API_URL` pointing at the environment API, deploys all three Workers and pushes `SESSION_SECRET` when it is set.

GitHub Actions runs the same two commands from `.github/workflows/deploy.yml`. Protect the `production` GitHub environment with required reviewers.

## First deploy checklist

1. Run bootstrap for the environment.
2. Seed reference data: `pnpm --filter @csms/api exec wrangler d1 execute DB --remote --file ../../packages/db/seed_reference.sql -c .wrangler-deploy/<env>.jsonc`.
3. Deploy, then check `https://csms-api-<env>.<subdomain>.workers.dev/health`.
4. Set the API hostname and the storefront custom domain (`credit.aggregated.besbpo.co.za`) in the Cloudflare dashboard.
5. Keep `LENDER=mock` until Nedbank sandbox sign-off (LND-003).
