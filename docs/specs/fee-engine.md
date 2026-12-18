# Fee engine specification

Source of truth: `scaffold/packages/fee-engine/src/index.ts`. Behaviour was cross-checked against the prototype on 20 scenarios and agrees to the cent (`data/fee-engine-golden-vectors.json`).

## Formula

```text
M  materials at customer price (CSMS uplift 4 to 16% already applied per line, rounded half up)
L  labour estimate = 35% of materials on lines where labour is financed inside the loan
base = M + L
surcharge: flat mode  = 8% of base if base <= R150 000, else 3% of base
           tiered mode = 8% of the first R150 000 + 3% of the rest
F  = R599 consultation fee (0 for an empty cart)
subtotal = M + L + surcharge + F
orchestration fee = 1.5% of subtotal, TRUNCATED to the cent
total to finance = subtotal + orchestration fee
```

Limits: below R30 000 shows a tip (core storefront suggested), above R400 000 blocks checkout.

## Required test

M = R38 600, no labour, flat mode: surcharge R3 088.00, F R599.00, subtotal R42 287.00, orchestration R634.30 (634.305 truncated), total **R42 921.30**.

## Rules

- Integer cents only; reject fractions.
- Labour "paid separately" (builder mandate) sets `labourInLoan = false`; labour then never enters the loan.
- Commission for creators is computed on materials and labour services only, never on surcharge, F, orchestration fee or interest.
- The orchestration fee is framed as a platform orchestration fee, not payment processing (legal review item LR-02).
- Loan terms offered for display: 6, 12, 24, 36, 48, 60, 72 months. The lender confirms which are open to the customer.
