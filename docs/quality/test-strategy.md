# Test strategy

| Layer | Tooling | Must cover |
|---|---|---|
| Unit | node:test | fee engine (golden vectors, rounding), state tables, roles, unwind, polling schedule |
| Contract | openapi examples validated by schemas; mock lender scenarios | every endpoint; lender error mapping |
| Integration | D1 local via wrangler; migrations apply and seed | DB constraints (two-person rule, loan term, one reward per order) |
| E2E | Playwright against staging with mock lender | build cart, approve, decline, no record, blocked, timeout after accept, cancel and unwind, supplier onboarding with agreement e-sign and bank verification, supplier payment two-person |
| Status and decisions | Playwright system project | all 14 status pages with references, approved/pending/declined/error screens, maintenance and 404 |
| Visual | Playwright snapshots from `design/wireframes` | 11 storefront and 9 console screens at 390 and 1280 px |
| Accessibility | axe + manual keyboard and screen reader pass | zero serious issues |
| Security | CI secret scan, dependency audit, external pen test before launch | threat-model controls; headers, CSRF and rate-limit tests |
| Performance (budgets, to be agreed) | k6 or similar | feed first view under 2.5 s on mid-range phone over 4G; API p95 under 300 ms excluding lender |

Money logic never merges red: the fee-engine golden vectors run on every pull request.
