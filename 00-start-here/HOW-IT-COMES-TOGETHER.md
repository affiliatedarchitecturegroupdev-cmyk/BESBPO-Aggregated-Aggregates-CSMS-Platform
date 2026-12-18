# How everything comes together

```mermaid
flowchart TB
  subgraph WHY[Why: owner intent]
    BP[Blueprint PDF 10 400 words] --> TM[Traceability matrix: 103 requirement groups]
    PA[135-page architecture PDF] --> PR[Page registry: routes, phases, tasks]
    DL[Decisions log D01-D22] --> SP
  end
  subgraph WHAT[What: specs]
    TM --> SP[Specs: fee engine, state machines, data model, roles, API, lender port, design system]
    PR --> BL[Backlog: 86 tasks with dependencies, estimates, human gates]
    SP --> BL
  end
  subgraph PROOF[Proof: reference implementations]
    PT[Storefront and console prototypes + 22 screenshots]
    SC[Scaffold packages: fee engine, lender port, domain, DB - tested]
  end
  SP --> SC
  PT --> BL
  BL --> AG[Agents build task by task under AGENTS.md]
  SC --> AG
  AG --> HG[Human gates: merge, legal, QS, finance, security, Nedbank]
  HG --> LV[Launch: P0 + P1]
  LV --> INC[Increments as zips on top of this master]
```

## Layers of the product

| Layer | What it is | Where specified | Where proven |
|---|---|---|---|
| Experience | Feed of cards, specs sheet, PAC, checkout, rewards, chat | design-system, component-inventory, page-registry | prototypes/storefront, wireframes |
| Money | fee engine, loan terms 6 to 72, unwind | fee-engine.md | scaffold/packages/fee-engine (golden vectors) |
| Credit | LenderPort, Nedbank sequence, states, polling | lenderport-specification.md | scaffold/packages/lender-port (mock + tests) |
| Operations | funds received, supplier orders and payments, templates validation, creators | roles-permissions, order-state-machine | prototypes/console, scaffold/packages/domain |
| Data | 22 tables with constraints | data-model.md | scaffold/packages/db (executed in SQLite) |
| Trust | threats, POPIA, legal register, tests | quality/, legal/ | (reviews pending) |
| Ecosystem | corporate site, core storefront, COD, Direct Desk, Escrow | ecosystem-links.md | footer in storefront prototype |

## Phases

| Phase | Goal | Tasks | Est. LoC |
|---|---|---|---|
| P0 Foundation | repo, Cloudflare, DB, tokens, test harness | 8 | 2 310 |
| P1 Launch | everything needed to take a real credit order end to end | 64 | 38 760 |
| P2 Growth | reviews, compare, returns self-service, ads, Direct Desk and COD/Escrow integration | 9 | 5 040 |
| P3 Enterprise | open supplier marketplace, second lender, wholesale, analytics | 5 | 6 400 |

## What is honestly not done yet

- No production app is running; `apps/*` are skeletons and were not type-checked (no network in the authoring sandbox).
- Storefront and console prototypes are separate pages without shared data (needs the API).
- Prices, ratings, case studies, coverage towns (9 of 193) are samples.
- Nedbank: sandbox access, written confirmations N1 to N9, and fee data are outstanding; the Nedbank adapter cannot be built before sandbox credentials.
- Legal: all consent text and policy wording are drafts pending a South African attorney (LR-01 to LR-10).
- Pending from the owner: social account links, Direct Desk / COD / Escrow documents, labour rate table from a QS, real product data and images, translations reviewed by native speakers.
- Estimates are planning estimates (±30%), not measurements.
