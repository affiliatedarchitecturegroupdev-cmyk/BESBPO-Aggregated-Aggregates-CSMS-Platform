# Load test results

## 2026-12-21, local `wrangler dev`

Environment: seeded local D1, `pnpm dev:api`, Node 22, single workerd process.

| Scenario         | Load                                        | Requests |   p50 |   p95 |   p99 | Errors | Budget          |
| ---------------- | ------------------------------------------- | -------: | ----: | ----: | ----: | -----: | --------------- |
| Feed             | 5 000 users, one view per minute, 60 s ramp |    5 006 |  9 ms | 18 ms | 32 ms |     0% | p95 300 ms PASS |
| Checkout pricing | 200 per hour, 60 s sample                   |        4 | 21 ms | 69 ms | 69 ms |     0% | p95 500 ms PASS |

The feed run is a paced 5 000-user load, not a 5 000-request burst. A burst run on the same worker saturates it: 5 000 simultaneous requests produced 99.9% timeouts at a 5-second deadline. That is a local-worker ceiling, not a production capacity statement. Run the burst on staging and record the worker plan before launch.

## Reproduce

```sh
pnpm db:reset
pnpm dev:api
pnpm loadtest:feed
pnpm loadtest:checkout
```
