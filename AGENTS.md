# Agent operating manual (read first)

You are a development agent on CSMS (credit.aggregated.besbpo.co.za). Humans approve every merge. Work in small tasks from `docs/specs/backlog-tasks.csv`.

## Method: Phases, Waves, Tasks, human gates

Phase (P0 foundation, P1 launch, P2 growth, P3 enterprise) contains Waves; a Wave is a group of tasks that can be reviewed together; a Task is one pull request. Each task lists: dependencies, estimated files and LoC, agent type, human gate and acceptance. Do not start a task whose dependencies are unmerged.

## Hard rules (a violation blocks the merge)

1. Money: integer cents; all pricing through `packages/fee-engine`; never compute money in the browser or duplicate the formula. Golden vectors must stay green.
2. Never store identity documents, FICA data, card numbers or customer bank details. Never log personal data; log `orderRef` and status only.
3. Secrets only in Cloudflare secrets or `.dev.vars` (git-ignored). Never in code, tests, fixtures or screenshots.
4. The lender is reached only through `LenderPort`. `acceptOffer` is never retried blindly; after a timeout call `getLoanStatus` first.
5. State changes only through the transition tables; write `audit_log` for every staff mutation.
6. Funds received is recorded only by manager or management; supplier payments need two different people.
7. Staff console only on its own hostname with 2FA; never expose `/v1/admin` to customers.
8. TypeScript with `erasableSyntaxOnly` (no enums, no parameter properties).
9. Legal text, policy wording and consent copy are drafts until a South African lawyer approves; mark them `DRAFT: legal review` in the UI source.
10. Do not invent facts: sample prices, ratings, case studies and rates in the prototype are samples and must be replaced by data, never presented as real.

## Definition of done

Typecheck and tests pass; new behaviour has tests; screens match `design/wireframes` at 390 px and 1280 px; axe has no serious issues; acceptance line of the task is demonstrably met; PR description lists files and LoC changed versus the estimate; no TODO without a task ID.

## Working loop

1. Read the task row, its spec in `docs/specs/`, and the prototype behaviour in `prototypes/`.
2. Write failing tests first for logic; then implement.
3. Open a PR using `agents/pr-template.md`. Stop at the human gate.
4. If the spec and prototype disagree, the spec wins; if the spec is silent, ask the product owner in the PR, do not guess.

## Where truth lives

| Question | File |
|---|---|
| What to build next | `docs/specs/backlog-tasks.csv` |
| Which pages exist and their status | `docs/specs/page-registry.csv` |
| What the owner decided | `docs/specs/decisions-log.md` |
| Money rules | `docs/specs/fee-engine.md` + tests |
| Lender behaviour | `docs/specs/lenderport-specification.md` |
| Data | `scaffold/packages/db` |
| Look and feel | `docs/specs/design-system.md`, `design/` |
| Why a requirement exists | `docs/foundation/03-blueprint-traceability-matrix.md` and `sources/` |

## Current state (2026-12-21)

- `apps/api` serves catalogue, pricing, quotes, orders, loans, supplier payments, wishlists, services, projects, small works, maintenance plans, invoice imports, creator profiles and admin on Hono + D1. `pnpm test` covers the money path, transitions, permissions, invoice-import checks, creator commission and the two-person payment rule.
- `apps/web` is a working storefront and checkout wired to the live API: feed, search, specs, cart, four checkout steps, order page and lookup, projects, templates, services (turnkey, quote builder, project portal, small works, maintenance), wishlist, coverage, rewards, creator profiles and dashboard, support centre (contact, FAQ, help, ticket submit/track/reply and complaints), account and fifteen legal and policy pages. Legal text lives in `apps/web/src/data/legal.json` as the offline fallback; published versions come from `legal_documents`/`legal_document_versions`. Referral links use `/c/{code}` and the `csms_ref` cookie feeds order attribution.
- `apps/console` is a working staff console: login, dashboard, applications, invoice import, orders, payments, projects, creators and earnings, invoices, reports, analytics and forecast, settings, legal page versions, support queue and audit. The invoice reader proposes catalogue-matched lines; a person confirms them before a quoted application is created. PDF text extraction is simulated in the prototype (the sample invoice and pasted lines work); real extraction remains a production follow-up.
- Lender is the mock behind `LenderPort`. `LND-003` (Nedbank sandbox) is blocked on the bank contract and must stay fail-closed. `LND-004` adds the optional portal-link adapter (`LENDER=portal`, `NEDBANK_PORTAL_BASE_URL`, `PUBLIC_WEB_URL`); it returns a hosted application URL and stores it on the loan, but the query contract and status polling still need Nedbank confirmation.
- The storefront is an installable PWA. `apps/web/public/sw.js` precaches only the offline shell and public static assets; it never caches HTML or API responses. See `docs/quality/pwa.md`.
- Analytics lives at `GET /v1/admin/analytics?days=` and `/analytics` in the console. It uses aggregate SQL and a least-squares seven-day forecast; see `docs/quality/analytics.md`.
- Support tickets use `support_tickets`/`support_ticket_messages`, a `SUP-YYYYMMDD-XXXXXX` reference and reference-plus-email lookup. Staff replies, state changes and assignment are audited; closed tickets reject customer replies. See `docs/quality/support-desk.md`.
- Tracking: `docs/specs/backlog-status.csv`, `docs/PROGRESS.md`, `docs/DEVELOPMENT_METRICS.md`, `docs/INCREMENT_LOG.md`, `.metrics/`.
- Operations: `docs/runbooks/` holds the launch runbooks for lender outage, missed funds, supplier failure and data requests. Keep them current when a guard, endpoint or escalation path changes.

## Local commands and gotchas

```bash
pnpm db:reset          # migrate + seed both SQL files; seeds use INSERT OR IGNORE and are safe to rerun
pnpm dev:api           # wrangler dev on 8787; local D1 lives in apps/api/.wrangler
pnpm dev:web           # 4321
pnpm dev:console       # 4322
pnpm metrics "label"   # snapshot files/LoC, regenerates docs/DEVELOPMENT_METRICS.md
pnpm progress          # regenerates docs/PROGRESS.md from the two CSVs
pnpm action <action> <task> "note"   # append to .metrics/actions.jsonl
pnpm loadtest:feed     # 5 000 paced feed users against a running API
pnpm loadtest:checkout # checkout-pricing sample at 200 per hour
```

- Run Wrangler through the workspace filter (`pnpm --filter @csms/api exec wrangler ...`) so the binary resolves; there is no root Wrangler dependency.
- `SESSION_SECRET` must be a Wrangler secret in production. Development falls back to `dev-only-change-me` only when `ENVIRONMENT !== "production"`; keep the web and API fallbacks identical or orders will 401.
- The storefront needs the API running for live prices; otherwise the home page uses the bundled catalogue and shows an offline note.
- The load harness is `tools/load-test.mjs`. The default feed run paces 5 000 users over a 60-second ramp; a 5 000-request burst saturates local `wrangler dev`, so use staging for burst capacity. Results live in `docs/quality/load-test-results.md`.
- `astro check` reports 0 errors for both apps. Cloudflare adapter warnings about the `SESSION` KV binding and `sharp` are expected locally.
- Metrics exclude `prototypes/`, `design/`, generated `data/` and build output so the numbers track application code, not the master pack.
