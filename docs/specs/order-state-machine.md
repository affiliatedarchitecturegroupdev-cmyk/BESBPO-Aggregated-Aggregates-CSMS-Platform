# Order and loan state machines

Both are transition tables in code (`packages/domain`, `packages/lender-port`) with tests. Illegal transitions return HTTP 409.

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> quoted
  quoted --> credit_pending: 30-day price lock
  credit_pending --> credit_approved
  credit_pending --> credit_declined
  credit_approved --> funds_received: manager or management records funds
  funds_received --> suppliers_ordered
  suppliers_ordered --> in_delivery
  in_delivery --> delivered
  delivered --> closed
  funds_received --> unwinding
  suppliers_ordered --> unwinding
  in_delivery --> unwinding
  delivered --> unwinding
  unwinding --> closed
  draft --> cancelled
  quoted --> cancelled
```

A failed delivery does not change the order state: AA remedies it (redeliver, replace, change supplier) and the customer is never asked to chase.

Loan states: draft, intent_created, bank_checked, offers_ready, accepted, loan_created, funds_received, unwinding, closed; terminal: declined, abandoned, failed, closed. See `lenderport-specification.md` for polling (10 s for 2 min, 2 min for 30 min, 30 min up to 48 h) and the hourly reconciliation job.

A quote is price-locked for 30 days from creation. The scheduled expiry job marks open or locked quotes `expired` after that window, and order creation rejects an expired quote.

Unwind (policy draft, needs lawyer): penalty fee (sample R1 500), supplier handling fee 15 to 20% on returnable goods, non-returnable goods lost or resold (0 to 50% recovery), leftover funds repay Nedbank, customer is told what they owe the bank and what they owe AA. Implemented as `estimateUnwind()`.
