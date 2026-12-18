# Software systems and packages

Versions are "current major at scaffold time"; the lockfile pins them. Nothing here was installed in the authoring sandbox (no network), so every dependency line is a plan, not a verified install. The first agent task (FND-001) must run `pnpm install` and fix any version drift.

## Platform services

| System | Use | Why |
|---|---|---|
| Cloudflare Workers | API, cron reconciliation | edge latency in South Africa region, cheap, simple deploys |
| Cloudflare D1 | primary database (SQLite) | fits modular monolith; migrations in `packages/db` |
| Cloudflare R2 | images, datasheets, supplier documents, invoices | no egress fees |
| Cloudflare KV | rate limits, idempotency keys, token cache | |
| Cloudflare Pages / Workers assets | storefront and console hosting | |
| Cloudflare Access | staff console gate (with 2FA) | |
| Supabase Auth | customer and staff identity | no passwords stored by us |
| Resend | transactional email | |
| WhatsApp Business (Meta) | notifications and chat hand-off | templates need Meta approval |
| Nedbank Loans API | lender, behind LenderPort | sandbox access pending |
| Typesense or CF-native search | catalogue search | decide in CAT-002 |
| Dokploy or Coolify (fallback) | self-host option if Cloudflare is ruled out | blueprint fallback |

## Packages

| Package | Where | Notes |
|---|---|---|
| astro, @astrojs/cloudflare, @astrojs/tailwind | web, console | server output |
| tailwindcss 3, design-tokens preset | web, console | tokens from `packages/design-tokens` |
| alpinejs, htmx.org | web | light interactivity, no SPA framework |
| hono | api | typed routes, middleware |
| wrangler, @cloudflare/workers-types | api | local dev, deploys, D1 migrations |
| typescript 5 | all | `erasableSyntaxOnly`: no enums or parameter properties, so Node can run TS directly |
| zod (or valibot) | shared | generated from `openapi.yaml` in FND-004 |
| @biomejs/biome | repo | lint and format |
| playwright, @axe-core/playwright | e2e, a11y | |
| node:test | unit tests | already used in the scaffold |

## Authoring-time verification (what was actually run)

- `packages/fee-engine`, `lender-port`, `domain`: `node --test` passes; `tsc --noEmit --strict` passes.
- `packages/db/migrations/0001_init.sql` and `seed.sql`: executed in SQLite; two CHECK constraints (two-person payment rule, loan term 6 to 72) proven to reject bad rows.
- `apps/api`, `apps/web`, `apps/console`: written but NOT type-checked or run (dependencies could not be installed). Treat them as a skeleton.
