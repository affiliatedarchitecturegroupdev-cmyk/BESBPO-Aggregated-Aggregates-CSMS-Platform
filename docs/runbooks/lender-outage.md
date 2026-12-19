# Runbook: lender outage

Use this runbook when the Nedbank lender adapter is failing, timing out, rate-limiting, or returning a state that does not match the order.

## Trigger

- `/health` returns `503`, or the API is reachable but lender calls fail.
- `lender_calls` shows a burst of failures or no new calls while orders sit in `credit_pending`.
- Customers report that the bank page will not load, the OTP does not arrive, or the application is stuck.
- The hourly reconciliation reports a rise in `loan.reconcile_failed`.

## Severity

- **SEV-1** if customers cannot complete credit applications, or if an accept may have succeeded without the order advancing.
- **SEV-2** if one customer or a small group is stuck and the rest of the platform is healthy.
- **SEV-3** if a single retryable timeout already recovered on its own.

## Impact

- New credit applications stop at `credit_pending`.
- Orders already approved may still move if the lender status endpoint works.
- Supplier payments and deliveries for affected orders must not start until the order is `funds_received`.
- A lost accept response can leave the lender with a loan and CSMS with `credit_pending`. This is the highest-risk case: never re-apply or ask the customer to apply again.

## First 10 minutes

1. Declare the incident in the operations channel. Name the IC and the start time.
2. Check the API:
   ```bash
   curl -fsS "https://csms-api-<env>.<subdomain>.workers.dev/health"
   ```
3. Check whether the failure is CSMS or the lender:
   - If `/health` is down, follow the API availability path first.
   - If `/health` is up but lender calls fail, continue here.
4. Capture the last two hours of calls:
   ```sql
   SELECT order_ref, method, status, created_at
   FROM lender_calls
   WHERE created_at > datetime('now','-2 hours')
   ORDER BY created_at DESC
   LIMIT 100;
   ```
5. Capture stuck orders and their loan state:
   ```sql
   SELECT o.order_ref, o.state AS order_state, l.state AS loan_state,
          l.lender_ref, l.poll_attempts, l.next_poll_at, l.updated_at
   FROM orders o JOIN loans l ON l.order_id=o.id
   WHERE o.state IN ('credit_pending','credit_approved')
   ORDER BY l.updated_at ASC
   LIMIT 100;
   ```
6. Tell support to stop promising approval. The approved message is only allowed when `loans.state = 'loan_created'` (or the order is `credit_approved` from the lender truth).

## Diagnosis

Work from the outside in. Do not change state until you know which step failed.

| Symptom | Check | Likely cause | Safe action |
| --- | --- | --- | --- |
| `createIntent` fails | `lender_calls.method='createIntent'`, API logs, lender status page | Lender down, credentials expired, or rate limit | Keep the order in `quoted`; retry through the normal start route after the lender recovers. |
| `getBankStatus` fails | `lender_calls`, order state `credit_pending` | Bank check timeout or blocked customer | Do not mark declined manually. Let the adapter return `isBlocked` or wait for reconciliation. |
| `getOffers` fails | `lender_calls.method='getOffers'` | No offers, declined, or lender outage | A `declined` error is a credit outcome, not an outage. Follow the decline path. |
| `acceptOffer` times out | `lender_calls`, `loans.state`, `loans.loan_ref` | Response lost after lender created the loan | Ask the lender for status first. The reconciler will move the order when the lender says `loan_created`. |
| Polling keeps failing | `lender_calls`, `loans.poll_attempts`, `next_poll_at` | Backoff is working; lender still down | Do not reset `poll_attempts` by hand. Wait for the next window or the hourly reconciliation. |
| Portal link fails | `LENDER=portal` and `NEDBANK_PORTAL_BASE_URL`, `NEDBANK_CLIENT_ID`, `NEDBANK_CLIENT_SECRET` | Portal-link configuration missing or bank contract not signed | Keep the route fail-closed. Use the normal adapter only if the bank has approved it. |

### Lost accept response

This is the case that causes double loans. Follow this order:

1. Read the loan row. If `loan_ref` is present or `state` is `loan_created`, the loan exists.
2. Call the lender status through the normal polling path or wait for the hourly reconciliation.
3. If the lender says `loan_created`, the reconciler moves the order to `credit_approved` and writes `order.transition` with reason `lender_reconciliation`.
4. If the lender says `declined`, the reconciler moves the order to `credit_declined`.
5. If the lender has no record, do **not** create a second loan until the lender confirms the first reference is closed. Escalate to the bank relationship owner.
6. Never ask the customer to submit a second application while the first reference is unresolved.

## Customer communication

Use the order reference and the current state. Do not expose lender internals.

- **Application not started:** "We could not reach the bank just now. Your application has not been submitted. Please try again in a few minutes."
- **Application submitted, status unknown:** "Your application is with the bank. We are checking the status and will update you. Please do not submit a second application."
- **Approved:** only after the order is `credit_approved`: "The bank has approved your credit. We will confirm the next step."
- **Declined:** use the approved decline wording. Do not call it a system error.

## Recovery

1. Restore the lender connection or wait for the lender to recover.
2. Let the scheduled polling and hourly reconciliation run. Do not force order states.
3. For a single stuck order that the reconciler cannot move, escalate to engineering with:
   - order reference,
   - loan id and lender reference,
   - the last `lender_calls` rows,
   - the lender's written confirmation of the loan state.
4. If a customer must be unblocked and the lender confirms no loan exists, the order may be cancelled through the normal cancellation path. A new application needs a new order and a fresh consent record.
5. If funds were already received, follow [missed-funds.md](missed-funds.md) before any supplier action.

## Closure criteria

- Lender calls succeed for a full polling cycle.
- No order is stuck in `credit_pending` without a known next action.
- Every affected order has an audit row or a ticket explaining why it did not move.
- Support has sent the customer update.
- A follow-up task exists for the alert or guard that was missing.

## Evidence to keep

- `/health` output and timestamps.
- `lender_calls` rows for the incident window.
- `orders` and `loans` rows for affected references.
- `audit_log` rows with `loan.*` and `order.transition` actions.
- Lender status page or support ticket reference.
- Customer messages sent and the times.

## Related code

- `apps/api/src/lender.ts` — adapter selection and fail-closed behaviour.
- `apps/api/src/routes/loans.ts` — start, bank status, offers, accept and portal-link routes.
- `apps/api/src/jobs/reconcile.ts` — polling and hourly reconciliation.
- `docs/specs/lenderport-specification.md` — the contract and rules.
