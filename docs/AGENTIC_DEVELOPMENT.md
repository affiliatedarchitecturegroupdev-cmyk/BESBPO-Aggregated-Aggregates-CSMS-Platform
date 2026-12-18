# Agentic development model

How work moves from the master pack to a merged, measured change. Humans approve every merge; agents do the reading, coding, testing and bookkeeping.

## 1. Sources of truth

| Question | File |
| --- | --- |
| What must be built? | `docs/specs/backlog-tasks.csv` |
| What is the state of each task? | `docs/specs/backlog-status.csv` |
| What is the product rule? | `docs/specs/`, `docs/foundation/`, `docs/legal/` |
| How does it look and behave? | `prototypes/`, `design/wireframes/` |
| What are the hard rules? | `AGENTS.md` |
| How big is the codebase now? | `docs/DEVELOPMENT_METRICS.md`, `.metrics/snapshots/` |
| How far are we? | `docs/PROGRESS.md` |
| What changed, when? | `docs/INCREMENT_LOG.md`, `.metrics/actions.jsonl` |

## 2. The loop

1. **Pick one task.** It must be `todo` in the status CSV and all `depends_on` tasks must be `done`. One task is one pull request.
2. **Read before writing.** Task row, its spec, the prototype screen, and the packages it touches. Write down the acceptance line you will prove.
3. **Test first for logic.** Fee engine vectors, state transitions, schemas, API routes. UI-only changes need a manual check at 390 px and 1280 px.
4. **Implement the smallest change.** No drive-by refactors. No new dependency without a reason in the PR.
5. **Verify.** `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm schemas:check`, `pnpm secrets:scan`, `pnpm audit:deps`, `pnpm build`, `pnpm e2e`. Run the journey end to end against the local API when the change touches checkout, orders, loans or payments.
6. **Measure.** `pnpm metrics` (snapshot files and LoC), `pnpm progress` (regenerate progress), append a row to `docs/INCREMENT_LOG.md`, update `backlog-status.csv`.
7. **Stop at the human gate.** Open the PR with files changed, LoC actual versus estimate, test evidence, and the acceptance line. A human approves the merge.

## 3. Increment record

Every increment records, at minimum:

- task IDs and the acceptance line;
- files added/changed and non-blank LoC added/removed (from `pnpm metrics` and `git diff --stat`);
- tests added and their result;
- screens or endpoints a reviewer can click;
- risks, follow-ups and the task ID that owns each one.

`.metrics/snapshots/*.json` is the machine record. `docs/DEVELOPMENT_METRICS.md` is the human table. `docs/INCREMENT_LOG.md` is the narrative. `.metrics/actions.jsonl` records individual agent actions (`node tools/log-action.mjs ...`) when a finer trail is useful.

## 4. Growth signals

| Signal | Where | Healthy direction |
| --- | --- | --- |
| Backlog done % | `docs/PROGRESS.md` | Up, with blocked items visible |
| LoC per area | `docs/DEVELOPMENT_METRICS.md` | Grows with tests, not duplicated formulas |
| Δ LoC versus estimate | PR description | Within the task's estimate, or explained |
| Test count and pass rate | `pnpm test` output | Tests grow with features |
| Blocked tasks | `docs/PROGRESS.md` | Shrinks; each has an owner and a dependency |
| Audit coverage | `audit_log` | Every staff mutation has a row |

## 5. Review checklist for a human gate

- Money path unchanged or covered by new golden vectors.
- No personal data in logs, fixtures or screenshots.
- State changes go through `packages/domain` transitions and write `audit_log`.
- Lender calls only through `LenderPort`, with the timeout rule respected.
- Legal copy still marked `DRAFT: legal review`.
- Sample data still labelled as sample.
- Typecheck, tests and build green; screens checked at 390 px and 1280 px.
- Status CSV, metrics, progress and increment log updated in the same PR.
