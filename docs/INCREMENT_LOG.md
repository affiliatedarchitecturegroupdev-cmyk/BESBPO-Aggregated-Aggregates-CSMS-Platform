# Increment log

One row per increment. Numbers come from `pnpm metrics` (files and non-blank LoC, excluding prototypes, generated data, build output and dependencies) and from `git status`/`git diff --stat` for the change itself.

| # | Date | Increment | Tasks | Files (total) | LoC (total) | Δ files | Δ LoC | Tests | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 2026-12-18 | Baseline: scaffold, packages, API, storefront, console | FND-001/003/005/006/008, CAT-001, PAC-001/002, CHK-001/002/003, LND-001/002, ORD-001, SUP-003, CON-001/002/003/006/007, AUTH-003, QA-001, WEB-001/002/003/005/007 | 163 | 8,911 | +163 | +8,911 | 14 pass (5 shared, 9 API) | First measured snapshot. Journey verified locally: cart → checkout → mock offer → accept → order page; console funds and two-person payment. |
| 1 | 2026-12-18 | Live API wiring, dev secret fallback, supplier seeds, tracking model | FND-003, SUP-001, SUP-002, CON-003, SUP-003, LND-002 | 166 | 9,602 | +3 | +691 | 14 pass | Storefront and console now read the live API. Added `ENVIRONMENT` and dev-only session fallback, seeded suppliers, made seeds idempotent, added `docs/PROGRESS.md`, `docs/DEVELOPMENT_METRICS.md`, `docs/AGENTIC_DEVELOPMENT.md` and `tools/dev-metrics.mjs`, `tools/progress.mjs`. |
| 2 | 2026-12-18 | Financed-amount guard, lint gate green, API test | ORD-001, QA-001 | 166 | 9,634 | 0 | +32 | 15 pass (5 shared, 10 API) | Orders reject financed totals outside R30 000–R400 000 with a reference. Biome scoped to source and made green. |
| 3 | 2026-12-18 | Contract-first schemas, Cloudflare deploy pipeline, Playwright E2E + visual baselines | FND-002, FND-004, FND-007, QA-001 | 187 | 10,736 | +21 | +1,102 | 46 unit + 14 E2E pass | `docs/specs/openapi.yaml` v0.2.0 (30 schemas) generates Zod via `tools/generate-schemas.mjs`; `schemas:check` guards drift. `infra/cloudflare` templates + bootstrap/deploy scripts; manual deploy workflow. Playwright covers the customer finance journey, manager/management console and 11 visual reference screens. Metrics now count E2E, infra and CI. FND-002 blocked on Cloudflare credentials. |
| 4 | 2026-12-18 | Launch hardening: security middleware, status pages, checkout decision screens, mock scenarios | SEC-001, ERR-001, CHK-004, LND-002 | 203 | 11,902 | +16 | +1,166 | 53 unit/integration + 38 E2E pass | API security headers, CSRF guard, 64 KB body cap and KV/memory rate limit; web and console headers plus cross-site write guards. 13 status codes + maintenance, reference codes and support routes. Approved/pending/declined/error checkout screens; API marks `credit_declined` on blocked/declined lender states. Dev-only mock scenario switch. CI gains `secrets:scan`, `audit:deps` (18 reviewed advisories) and `lint`. |
| 5 | 2026-12-18 | Background reliability: price lock expiry, polling scheduler and reconciliation order sync | PAC-004, LND-005 | 205 | 12,094 | +2 | +192 | 57 unit/integration + 38 E2E pass | Every-minute lender polling with 10 s / 2 min / 30 min backoff; top-of-hour full reconciliation ignores backoff and syncs `loan_created` to `credit_approved` (and `declined` to `credit_declined`) so a missed accept update cannot leave an order stuck. Quote expiry job marks open/locked quotes expired after 30 days, rejects them at order creation and writes a system audit row. Migration adds `poll_attempts` and the quote-expiry index. |

## How to add a row

1. Finish and verify the task.
2. `pnpm metrics` with a label, then `pnpm progress`.
3. Copy the new totals from `docs/DEVELOPMENT_METRICS.md`; compute Δ against the previous row.
4. Add the row above, update `docs/specs/backlog-status.csv`, and open the PR.
