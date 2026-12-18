# Decisions log (owner decisions, as recorded)

Source: owner messages through 2026-12-16. "Owner" is Fortune. Items marked CONFIRM need an external answer.

| # | Date | Decision |
|---|---|---|
| D01 | 12-08 | Template validation: quantity surveyor and builder validate; QS has highest precedence; until hired, management validates |
| D02 | 12-08 | Garage assumptions approved; two door options; Good/Better/Best picks approved |
| D03 | 12-08 | Cancellation and unwind rules approved; price lock is 30 days |
| D04 | 12-08 | Nedbank handles KYC and FICA and the credit application; CSMS never stores those documents |
| D05 | 12-08 | Sales team manages images; suppliers may provide; text-only cards allowed; no placeholders |
| D06 | 12-08 | WhatsApp Business approved; isiZulu and Afrikaans added |
| D07 | 12-11 | AA pays suppliers by EFT within 24 hours of receiving funds |
| D08 | 12-11 | Failed delivery after funding: AA responsible, never the customer |
| D09 | 12-11 | Creators paid by EFT, Facebook-style statements; one reward per order; commission only on materials and services; Pending/Confirmed/Paid; volume-tiered cash rates (RAS 0.5% to 1.2% cash, monthly within 21 working days; SVR 0.8% as vouchers); no buying through own link |
| D10 | 12-11 | 1.5% fee kept by AA, positioned as platform orchestration fee, not payment processing |
| D11 | 12-11 | Every supplier signs a standard agreement before go-live |
| D12 | 12-13 | Only sales managers and management record funds received |
| D13 | 12-13 | Admin and sales console approved; staffing suggestions accepted |
| D14 | 12-15 | Planning maximum loan R400 000 (CONFIRM: Nedbank pages show R300 000 and R400 000) |
| D15 | 12-15 | Loan funds go to Aggregated Aggregates, not the customer (CONFIRM with Nedbank) |
| D16 | 12-15 | R599 fee, surcharge, consultation and orchestration fee sit inside the loan as internal platform charges (lawyer review) |
| D17 | 12-15 | Order reference and polling vs webhook delegated to Claude: own order ref always; polling with backoff plus hourly reconciliation until webhooks confirmed |
| D18 | 12-15 | Unwind: penalty fee; returnable goods 15 to 20% supplier handling; non-returnable lost or resold; leftover repays Nedbank; customer told what they owe the bank and AA |
| D19 | 12-15 | Keep product cards, no product pages; add "Specs and details" link (built) |
| D20 | 12-16 | Footer links five ecosystem platforms; real social icons (links to follow); assistant becomes chat bubble; merchandising sections added; all loan terms 6 to 72 months visible and not biased to 48 |
| D21 | 12-16 | Increments will be packaged as zips that build on the master zip (see `increments/README.md`) |
| D22 | 12-16 | Direct Desk and other platform documents will follow later for prototyping |
| D23 | 12-18 | Self-host Inter, Space Grotesk and IBM Plex Mono woff2 files; no Google Fonts request; CSP allows fonts from self only |

## Still open

Eligibility and decline rate; Nedbank interest, initiation, service fees and insurance prices; merchant fee or commission; sandbox timeline; webhook availability; cooling-off and early settlement process; labour rate table from a QS; real product ranking by sales; lawyer review items (`docs/legal/legal-review-register.md`).
