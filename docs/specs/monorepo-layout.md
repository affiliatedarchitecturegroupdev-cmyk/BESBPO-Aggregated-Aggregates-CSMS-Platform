# Monorepo layout

```text
scaffold/
  apps/
    web/        Astro storefront (feed, cards, specs sheet, checkout, account)
    console/    Astro staff console (own hostname)
    api/        Hono on Workers (routes, middleware, jobs, lender factory)
  packages/
    fee-engine/   pure money logic + golden vectors (DONE, tested)
    lender-port/  LenderPort, state table, mock, errors, polling schedule (DONE, tested)
    domain/       order state machine, roles, two-person rule, unwind estimate (DONE, tested)
    db/           migrations, seed.sql (DONE, executed in SQLite)
    design-tokens/ tokens.json, tokens.css, tailwind preset
    shared/       generated schemas (FND-004)
  tools/        count-loc, manifest, make-increment, apply-increment
  .github/workflows/ci.yml
```

Dependency rule: apps import packages; packages never import apps; `fee-engine` imports nothing.
