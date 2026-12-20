# CSMS — Credit Social Media Sales platform

Aggregated Aggregates (Besbpo Group Pty Ltd) · `credit.aggregated.besbpo.co.za`

A Nedbank-financed, card-based, credit-only shopping app for building materials, home improvement and installed projects. Customers build a project, see an indicative instalment, choose a Nedbank term, accept an offer and track the order. Staff run applications, funds, supplier payments, reports and settings from a separate console.

## What is in the repo

| Path | Purpose | Stack |
| --- | --- | --- |
| `apps/api` | Catalogue, pricing, quotes, orders, loans, supplier payments, admin, webhooks | Hono on Cloudflare Workers, D1, R2, KV |
| `apps/web` | Customer storefront and checkout | Astro 5 (SSR) + Tailwind |
| `apps/console` | Staff console (separate host in production) | Astro 5 (SSR) + Tailwind |
| `packages/fee-engine` | The only place money is computed: uplift, surcharges, instalments | TypeScript, golden vectors |
| `packages/domain` | Order and loan state machines, roles and permissions | TypeScript |
| `packages/shared` | Zod request/response schemas, error codes, signed sessions | TypeScript |
| `packages/lender-port` | `LenderPort` contract and mock lender | TypeScript |
| `packages/db` | D1 migrations and sample seeds | SQL |
| `docs` | Specs, backlog, progress, metrics, runbooks, legal drafts, quality | Markdown |

## Run it locally

Requires Node 22.18+, pnpm 10, and network access for the first install.

```bash
pnpm install
pnpm db:reset          # apply migrations, seed catalogue and reference data (idempotent)
pnpm dev:api           # http://localhost:8787  (/health, /v1/*)
pnpm dev:web           # http://localhost:4321
pnpm dev:console       # http://localhost:4322
```

The storefront calls the API through `PUBLIC_API_BASE` (default `http://localhost:8787`). If the API is unreachable the home page falls back to the bundled catalogue and says so.

With the mock lender, switch scenarios outside production: `curl -X POST http://localhost:8787/v1/dev/lender-scenario -H 'content-type: application/json' -d '{"scenario":"decline"}'`. Allowed values are `approve`, `no_record`, `blocked`, `decline`, `timeout_after_accept` and `duplicate_accept`. Production returns 404.

The API reads `SESSION_SECRET` from Cloudflare secrets in production. In development it falls back to `dev-only-change-me` when `ENVIRONMENT` is not `production`, matching the web app. Set `SESSION_SECRET` as a Wrangler secret before any deployed environment.

The console also reads `STAFF_TOTP_SECRET`. TOTP 2FA is checked on the server and staff sessions without the `totp` method are rejected by both the console middleware and the API. In development the login page prefills a code from the demo secret; in production no code is shown and the build must receive `STAFF_TOTP_SECRET`. Per-person enrolment and Cloudflare Access remain the production step for AUTH-003.

Transactional email goes through Resend when `RESEND_API_KEY` is set. Without a key the API still renders the message and records it in `email_outbox` with status `logged`, so local flows and tests never call the provider. All 16 templates render in English, isiZulu and Afrikaans from the request `Accept-Language` header. `EMAIL_FROM` overrides the default sender.

In-app notifications live in `notifications` and are read at `/account/notifications`. WhatsApp uses the Meta Cloud API through `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`. Sending stays blocked until `WHATSAPP_TEMPLATES_APPROVED=true`, because Meta must approve each template first; without credentials the message is recorded in `whatsapp_outbox` as `logged`. The approved templates are `order_update`, `payment_reminder` and `creator_payout`.

Cookie consent is recorded in the `csms_consent` cookie for signed-out visitors and in `consent_events` for signed-in customers. The banner offers essential-only and accept-all, and `/legal/cookies` lets a customer change analytics and marketing separately. No non-essential script loads before a choice is made.

The account area at `/account/profile` edits contact details, keeps saved addresses and lists recent sign-ins. Customers can download every record CSMS holds as JSON, or delete their account. Deletion clears contact details, addresses and notifications; order records stay for legal and accounting duties without the contact details.

The console page `/catalogue` edits every product spec row and uploads PDF datasheets to R2. Datasheets are served through the API, so the bucket never needs a public hostname. Uploads replace the previous object and are capped at 8 MB.

Creator bank account numbers are sealed with AES-GCM under `PAYOUT_SECRET` (falling back to `SESSION_SECRET` outside production). Only the last four digits and a hash are stored in clear text. Rotating the secret makes existing sealed account numbers unreadable, so treat it like the session secret.

Console sign-in is a demo role picker: `sales@besbpo.test`, `finance@besbpo.test`, `manager@besbpo.test`, `mgmt@besbpo.test`. Production replaces this with Supabase Auth, 2FA and a separate hostname (AUTH-001, AUTH-002).

## Customer journey (implemented)

1. Feed at `/` with departments, search, specs sheet, indicative monthly estimate and bundle recipes.
2. Cart at `/cart`: quantity, labour inside the loan or paid separately, fee breakdown from the fee engine.
3. Checkout: `/checkout` (contact) → `/checkout/delivery` → `/checkout/offers` (creates quote, order and mock loan intent) → `/checkout/review` (term, insurance, funds statement) → `/checkout/decision/approved` (or pending/declined/error) → `/orders/[ref]`.
4. Order page: timeline, accepted offer and cancellation estimate. `/orders/lookup` finds an order by reference for the signed-in customer.
5. Status pages: `/status/[code]` for 400/401/403/404/405/408/409/410/429/500/502/503/504 and `/maintenance`, each with a reference code and support route.
6. Account, coverage checker, projects, templates, rewards, support and four draft legal pages.

## Staff journey (implemented)

- `/login` → dashboard with pipeline counts.
- `/applications` queue; `/orders` list and `/orders/[id]` detail.
- Funds received: sales manager or management only (CON-003).
- Supplier orders and supplier payments: finance prepares, a different manager approves (SUP-003).
- `/reports` for pipeline, funds and payment exposure; `/settings` management-only writes; `/audit` trail.

## Rules that must not break

1. Money is integer cents and only `packages/fee-engine` computes it.
2. No identity documents, FICA data, card numbers or customer bank details are stored or logged.
3. The lender is reached only through `LenderPort`. Never retry `acceptOffer` blindly; check `getLoanStatus` first.
4. Every staff mutation writes `audit_log`.
5. Legal copy is a draft until a South African attorney signs it off (`DRAFT: legal review`).
6. Sample prices, rates and suppliers are samples, not facts.

## Operations

Launch runbooks live in [`docs/runbooks/`](docs/runbooks/README.md): lender outage, missed funds, supplier failure and data requests. They name the incident roles, safe recovery steps, customer messages and the evidence to keep.

## Quality and tracking

```bash
pnpm test              # fee engine, domain tables, shared schemas, API integration tests
pnpm typecheck         # every workspace package and app (astro check for apps)
pnpm lint              # biome
pnpm build             # production build of web and console
pnpm schemas:check     # fail if generated Zod drifts from docs/specs/openapi.yaml
pnpm secrets:scan      # fail if a tracked file looks like it holds a credential
pnpm audit:deps        # fail on unreviewed high/critical advisories (docs/quality/audit-allowlist.json)
pnpm e2e               # Playwright: customer finance journey, staff console, status/security/decision screens, visual baselines
pnpm e2e:update        # refresh visual baselines after an intended UI change
pnpm metrics           # snapshot files and LoC into .metrics/snapshots and docs/DEVELOPMENT_METRICS.md
pnpm progress          # regenerate docs/PROGRESS.md from the backlog and status CSV
pnpm loc               # quick file/LoC table by extension
```

- Backlog: `docs/specs/backlog-tasks.csv` (86 tasks, P0–P3).
- Status: `docs/specs/backlog-status.csv` (done / in_progress / blocked / todo with notes).
- Progress: `docs/PROGRESS.md` (generated).
- Growth: `docs/DEVELOPMENT_METRICS.md` (generated, one row per increment).
- Increment history: `docs/INCREMENT_LOG.md`.
- Method: `docs/AGENTIC_DEVELOPMENT.md` and `AGENTS.md`.

## Not done yet (highlights)

Nedbank sandbox adapter (LND-003, blocked on the bank contract), Supabase Auth and 2FA, notifications (email and WhatsApp), supplier onboarding, remaining legal pages and cookie consent, accessibility audit, cancel and supplier-pay E2E journeys, external penetration test. Rate limits, CSRF guards, security headers, status pages, the price-lock expiry job, lender polling with backoff and the secret/dependency gates are in place. Cloudflare projects and deploys are blocked on `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` (FND-002); the templates and scripts are ready in `infra/cloudflare`. See `docs/PROGRESS.md` for the live list.
