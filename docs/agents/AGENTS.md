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

## Toolchain and gates

- Node 22 + pnpm 10 (use `corepack pnpm` if `pnpm` is not on PATH). `pnpm dev` runs API, storefront and console together.
- Run before every PR: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm schemas:check`, `pnpm secrets:scan`, `pnpm audit:deps`, `pnpm build`, `pnpm e2e`.
- `pnpm secrets:scan` fails on credentials in tracked files. `pnpm audit:deps` fails on high/critical advisories unless reviewed in `docs/quality/audit-allowlist.json`; every entry needs a reason, owner and review date.
- The OpenAPI file is the contract. Edit `docs/specs/openapi.yaml`, run `pnpm schemas:generate`, commit the generated file; `schemas:check` fails on drift.
- Mock lender scenarios: `POST /v1/dev/lender-scenario` with `approve`, `no_record`, `blocked`, `decline`, `timeout_after_accept` or `duplicate_accept`. It returns 404 in production or when `LENDER=nedbank`. Never add a production path that switches lender behaviour.
- Playwright starts all three apps and resets the local D1 database. Visual baselines are in `e2e/visual.spec.ts-snapshots`; refresh only with `pnpm e2e:update` and explain the change in the PR.
- Cloudflare: templates live in `infra/cloudflare`. `pnpm cf:bootstrap` needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; `pnpm deploy:dev|staging|production` deploys after bootstrap. The manual deploy workflow is `.github/workflows/deploy.yml`.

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
