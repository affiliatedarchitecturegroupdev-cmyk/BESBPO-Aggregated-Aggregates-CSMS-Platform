# Estimates: files, lines of code, effort drivers

Computed from `docs/specs/backlog-tasks.csv` (generators in `tools/generators/`); recompute when tasks change. **These are planning estimates, not measurements.** Method: each task row carries an estimated file count and non-blank lines of code (LoC) based on the size of the matching prototype behaviour and typical production code for it (typed, tested, with error states). Use a ±30% band. Track estimate versus actual in every pull request so the model calibrates after the first wave.

## Headline

| Scope | Tasks | Files | LoC (non-blank) | Range at ±30% (LoC) |
|---|---|---|---|---|
| P0 | 8 | 64 | 2,310 | 1,617 to 3,003 |
| P1 | 64 | 608 | 38,760 | 27,132 to 50,388 |
| P2 | 9 | 78 | 5,040 | 3,528 to 6,552 |
| P3 | 5 | 78 | 6,400 | 4,480 to 8,320 |
| **P0 + P1 (launch)** | 72 | 672 | 41,070 | 28,748 to 53,391 |
| **All phases** | 86 | 828 | 52,510 | 36,757 to 68,263 |

Files and LoC above are the *application and test code to be written by the tasks*, in addition to what already exists in this pack (below). Tests are included in the task estimates (QA tasks add shared harnesses).

## By epic

| Phase | Epic | Tasks | Files | LoC |
|---|---|---|---|---|
| P0 | Foundation | 8 | 64 | 2,310 |
| P1 | Catalogue | 5 | 41 | 2,170 |
| P1 | Storefront | 9 | 75 | 4,390 |
| P1 | Cart | 5 | 42 | 2,720 |
| P1 | Templates | 2 | 36 | 2,600 |
| P1 | Accounts | 4 | 44 | 2,400 |
| P1 | Checkout | 4 | 34 | 2,200 |
| P1 | Lender | 5 | 30 | 2,540 |
| P1 | Orders | 4 | 36 | 2,320 |
| P1 | Suppliers | 4 | 40 | 2,660 |
| P1 | Console | 7 | 72 | 4,760 |
| P1 | Creators | 2 | 22 | 1,460 |
| P1 | Notifications | 2 | 26 | 1,420 |
| P1 | Legal | 3 | 34 | 1,480 |
| P1 | System | 1 | 12 | 420 |
| P1 | Support | 1 | 16 | 1,000 |
| P1 | Security | 2 | 8 | 620 |
| P1 | Quality | 3 | 40 | 3,600 |
| P1 | Operations | 1 | 0 | 0 |
| P2 | Growth | 9 | 78 | 5,040 |
| P3 | Enterprise | 5 | 78 | 6,400 |

## What already exists in this pack

| Item | Files | Non-blank lines |
|---|---|---|
| Scaffold code, config, SQL (tested where stated) | 50 | 1,320 |
| of which tests | 3 | 129 |
| Working prototypes and wave sources (behavioural reference; HTML is packed into very long lines, so lines understate size: storefront about 158 KB, console about 38 KB, wave sources about 40 KB) | 12 | 1,645 |
| Documents, specs, registries | 28 | 1,438 |

The prototypes are throwaway reference implementations in a single HTML file each; none of their code is intended for production. The scaffold packages (fee-engine, lender-port, domain, db) are intended for production.

## Pages

The 135-entry page architecture is mapped to routes, templates and tasks in `page-registry.csv`. Do not build 135 URLs: errors share one template, products share one card and sheet, orders share one detail template.

| CSMS phase | Pages |
|---|---|
| NA | 5 |
| P1 | 98 |
| P2 | 21 |
| P3 | 11 |

| Prototype status | Pages |
|---|---|
| Built | 36 |
| Linked | 7 |
| N/A | 5 |
| Not started | 60 |
| Partial | 27 |

## Review load and critical path

Human gates by type: review: 46, merge: 16, legal review: 6, security review: 4, finance review: 3, documents from owner: 2, human translator: 1, QS sign-off: 1, Nedbank sandbox access: 1, Nedbank confirmation: 1, management only: 1, Meta template approval: 1, lawyer: 1, external tester: 1, owner consent: 1.

Agent types by task count: backend 29, fullstack 27, frontend 20, qa 5, infra 2, security 2, docs 1.

Longest dependency chain: **13 tasks** (FND-001 -> FND-002 -> FND-003 -> CAT-001 -> WEB-001 -> PAC-001 -> PAC-002 -> PAC-004 -> ORD-001 -> SUP-002 -> SUP-003 -> ENT-001 -> ENT-003). Anything off this chain can run in parallel with other agents.

### Calendar model (assumption-driven, not a forecast)

Calendar time is limited by how many tasks humans can review and merge per week, not by agent typing speed. With a review capacity of R reviewed tasks per week, the P0 + P1 launch scope of 72 tasks takes about 72 / R weeks of merging, plus waiting time for external gates (legal, Nedbank sandbox, Meta template approval, pen test).

| Reviewed tasks per week | Weeks for P0 + P1 merging only |
|---|---|
| 8 | 9 |
| 12 | 6 |
| 16 | 5 |
| 24 | 3 |

External gates that can delay launch regardless of build speed: Nedbank sandbox and written answers (N1, N2, N7), lawyer review (LR-01 to LR-10), Meta WhatsApp template approval, QS rate table and template validation, supplier agreements signed, real product data and images, penetration test.

## Infrastructure and running cost

Not priced here: I could not verify current vendor prices from the sandbox. Add a pricing task to the backlog (not yet in it) to price Cloudflare, Supabase, Resend, WhatsApp conversations and search for expected volumes.
