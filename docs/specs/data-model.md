# Data model

DDL: `scaffold/packages/db/migrations/0001_init.sql` (22 tables, executed and constraint-tested). Money is INTEGER cents; times are ISO-8601 UTC.

```mermaid
erDiagram
  users ||--o{ addresses : has
  users ||--o| staff : is
  users ||--o{ quotes : makes
  quotes ||--o{ quote_lines : has
  quotes ||--o| orders : becomes
  orders ||--|| loans : financed_by
  orders ||--o{ funds_receipts : receives
  orders ||--o{ supplier_orders : splits_into
  suppliers ||--o{ supplier_orders : fulfils
  supplier_orders ||--o{ supplier_payments : paid_by
  products }o--|| product_classes : in
  products ||--o{ product_relations : goes_with
  users ||--o| creators : may_be
  creators ||--o{ earnings : earns
  orders ||--o| earnings : one_reward_per_order
```

Design rules baked into constraints: one reward per order (`earnings.order_id UNIQUE`); two-person supplier payments (`CHECK approved_by <> prepared_by`); loan term 6 to 72; supplier payment `due_by` set to funds received + 24 h.

Not stored, by design: identity documents, FICA data, bank details or cards of customers (Nedbank holds them). Supplier bank details are stored only after verification and changes follow Schedule C of the supplier agreement.
