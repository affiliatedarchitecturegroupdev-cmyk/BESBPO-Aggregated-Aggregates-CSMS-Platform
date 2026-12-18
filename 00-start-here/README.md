# CSMS master pack (version 1.0.0)

Credit Social Media Sales for Aggregated Aggregates (Besbpo Group (Pty) Ltd): a Nedbank-financed, card-based, credit-only shopping app. This zip is everything a development agent or human needs to start building, and how all of it fits together.

## How to read it (30 minutes)

1. `00-start-here/HOW-IT-COMES-TOGETHER.md` — the one-page map: phases, layers, what exists, what is missing.
2. `docs/agents/AGENTS.md` — rules agents must follow.
3. `docs/specs/decisions-log.md` — what the owner has decided.
4. `docs/specs/architecture.md` — system, money flow, hostnames.
5. `estimates/estimates.md` — tasks, files, lines of code, review load.

## Folder map

| Folder | Contents |
|---|---|
| `docs/foundation` | Foundation blueprint, gap analysis, 103-group traceability matrix |
| `docs/specs` | Architecture, stack and packages, fee engine, state machines, data model, roles, API (OpenAPI), design system, components, ecosystem links, decisions, **page registry (135)**, **backlog (86 tasks)**, LenderPort |
| `docs/research` | Labour rates, product placement, delivery partners, turnkey patterns (with sources) |
| `docs/legal` | Supplier agreement template, legal review register, Nedbank open questions |
| `docs/quality` | Threat model, POPIA data map, test strategy |
| `docs/agents` | Operating manual, PR template, review checklist |
| `design` | Tokens, brand notes, 22 wireframe screenshots of the working prototypes |
| `prototypes` | Storefront and console prototypes (open `index.html`), wave sources |
| `scaffold` | Monorepo skeleton: tested fee engine, lender port, domain rules, DB schema + seed; app skeletons |
| `data` | Prototype data as JSON, golden vectors, registries |
| `sources` | Original blueprint PDF, 135-page architecture PDF, brand files |
| `estimates` | Files, LoC, effort drivers |
| `increments` | Convention and tools for later zips |
| `tools` | manifest check, LoC counter, increment tools, generators |

Verify integrity: `node tools/manifest.mjs --check`.
