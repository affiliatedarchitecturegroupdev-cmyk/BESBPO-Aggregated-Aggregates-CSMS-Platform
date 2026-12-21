# Load testing

`tools/load-test.mjs` is a dependency-free harness. It uses native `fetch`, so it runs in the same Node version as the rest of the toolchain.

## Budgets

- API p95 under 300 ms, excluding the lender, from `test-strategy.md`.
- Feed first view under 2.5 s on a mid-range phone over 4G. The API budget is the server-side part of that view.
- Error rate at or below 1%.

## Feed: 5 000 concurrent users

Start the API, then run:

```sh
pnpm loadtest:feed
```

Equivalent:

```sh
node tools/load-test.mjs --scenario feed --base-url http://127.0.0.1:8787 --concurrency 5000 --requests 1 --p95-ms 300
```

Each virtual user requests `GET /v1/catalogue/products?limit=24`, the query the feed uses. The default run holds 5 000 users, gives each a 60-second think time and staggers arrivals over 60 seconds, so the steady rate is about 83 feed views per second. That is 5 000 active users each viewing the feed once a minute. Measure p50/p95/p99; the harness exits non-zero when p95 or the error rate misses its budget.

For a burst test, remove the think time and ramp: `--think-time-ms 0 --ramp-ms 0`. A laptop-sized `wrangler dev` worker will not pass that burst; use staging for the number that goes in a release ticket.

## Checkout: 200 per hour

The checkout hot path is quote pricing before order creation. Run a short sample:

```sh
pnpm loadtest:checkout
```

A full hour at the target rate:

```sh
node tools/load-test.mjs --scenario checkout --duration 3600 --rate-per-hour 200 --p95-ms 500
```

The harness spaces requests evenly over the duration. A 60-second sample sends about four requests, which is the same rate as 200 per hour, without waiting an hour in CI.

## Interpretation

Run the feed test against the production-shaped staging worker, not a laptop, before a release. Record the p95, error rate and worker plan in the release ticket. A passing local run only proves the harness and the seeded database; it does not prove Cloudflare capacity.

The load test does not call the Nedbank sandbox. Lender latency is excluded from the API budget and is measured separately by `LND-003`. Local results are recorded in `load-test-results.md`.
