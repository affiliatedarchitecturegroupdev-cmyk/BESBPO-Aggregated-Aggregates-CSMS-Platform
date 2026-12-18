# CSMS Foundation Blueprint - Aggregated Aggregates

Dec 6, 2026 · @Fortune Ndaba, You Can Call Me Fortune.

## Vision and design principles

CSMS is a social, Pinterest-style credit storefront at credit.aggregated.besbpo.co.za where a shopper builds a whole project (roof, kitchen, second dwelling), sees the monthly cost live, and applies for Nedbank credit of R30 000 to R400 000 over 6 to 72 months in one flow. Aggregated Aggregates orchestrates; Nedbank assesses and lends.

The blueprint reduces to eight principles that every later design decision must satisfy:

1. **Project first, product second.** Cards (Product, Bundle, Combo, Full Suite) are the unit of shopping; the Products Application Cart (PAC) is the working canvas.
2. **Conversation plus feed.** Natural-language typing and drag-and-drop card editing build the PAC together, like chatting to an agent while scrolling a feed.
3. **Affordability is always visible.** A live repayment estimate follows the shopper from first card to Checkout Affordability.
4. **Nedbank is the lender, visibly.** The platform never presents itself as a credit provider or adviser; every estimate is labelled theoretical.
5. **Trust is the product.** Coverage map, turnaround times (2 to 14 working days), funds-held-by-Besbpo model and a transparent project portal answer the "can I trust an online seller" objection.
6. **One catalogue, many fronts.** The 12 000+ product catalogue is syndicated from the core storefront; CSMS changes presentation (Product Class Model) and price (4% to 16% above Retail Walk-in), not data ownership.
7. **Community drives acquisition.** 99.9% of leads come from social media, so sharing (SVR), affiliates (RAS), influencer profiles and supplier pages are core, not add-ons.
8. **Cheap to run, easy to leave.** Cloudflare-first, open-source, modular, with an escape hatch to self-hosted services; security and tests built in from wave one.

## Requirements digest

The 39 blueprint sections collapse into 12 build modules. Each module gets an owner service in the architecture and a wave in the roadmap.

| Module | Blueprint sections | What it must deliver |
| --- | --- | --- |
| M1 Identity and accounts | 1.6, 1.19, 8 | Isolated CSMS accounts, Supabase Auth, email plus X, Facebook, Google, Microsoft sign-in, Resend invites, profile and delivery details |
| M2 Catalogue | 14, 17 | Syndicated 12 000+ SKU catalogue, 5 designations, Product Class Model (class image, named products, spec text cards), share buttons |
| M3 Cards and PAC builder | 1.11 to 1.15 | Product, Bundle, Combo, Full Suite cards; drag-and-drop editing; language-driven building; collateral realignment |
| M4 Pricing and fees | 1.17, 14.8, 20 | CSMS price uplift 4% to 16%, 35% labour estimate, facilitation surcharge, R599 consultation fee, 1.5% processing fee |
| M5 Credit and affordability | 1.16, 6, 15, 21, 36.1 to 36.3 | Affordability calculator, Checkout Affordability, Nedbank Loans API, status tracking, credit wishlist, cash and EFT fallback |
| M6 Fulfilment and trust | 33, 34, 35 | Location detection, coverage map (OpenStreetMap), 2 to 14 day turnaround messaging, Pargo pickup, delivery partners |
| M7 Social layer | 1.18, 24, 25 | Sales Timeline, heart reactions, comment-style reviews limited to approved purchasers, influencer mode, follows, supplier pages |
| M8 Growth engines | 16, 22, 23 | Ad system, Social Volt Rewards (SVR), Referral Affiliate System (RAS) with monthly cash payouts |
| M9 Services and projects | 26 to 31 | Priced services, turnkey presentation, quotation upload and reading, admin and client project portals, small works marketplace, maintenance plans |
| M10 Communication and AI | 12, 36.4 to 36.7, 38 | Non-LLM shopping bot, agent orchestration, in-store notifications, Resend transactional email, human plus agent chat |
| M11 Operations back office | 7, 13, 37 | Sales admin for approved and declined deals, analytics, CRM, automatic invoicing (credit and cash), data capture under POPIA |
| M12 Platform and governance | 3, 4, 9, 18, 39 | Integration with landing site and storefront, 135-page catalogue, monorepo, security, tests, CI/CD, HITLAD process |

The 135-page catalogue is mapped to modules in the experience architecture section; it is a catalogue of templates, not 135 URLs.

## Decisions needed, conflicts and risks

The blueprint is coherent, but ten points need a decision or a legal or partner answer before the related wave starts. None blocks Wave 1. I am not a lawyer; items 1 to 3 need a South African attorney.

| # | Issue | Why it matters | Proposed handling |
| --- | --- | --- | --- |
| 1 | Fees added to the financed amount (3% to 8% surcharge, R599, 1.5%) | If these sit inside the Nedbank loan, the National Credit Act treatment of credit-related fees and Besbpo's own status (credit intermediary or seller) must be settled | Legal opinion first. Build fees as configurable line items that can be billed inside the quote or separately as service fees |
| 2 | Funds flow: Nedbank pays Besbpo, Besbpo pays contractors | Holding customer money for services touches prepayment and trust-account rules under the CPA, plus VAT invoicing | Counsel to confirm structure; design ledger and milestone-release workflow either way |
| 3 | Nedbank Loans API access | The public API portal may not permit third-party origination; fields, webhooks and sandbox are unknown | Partnership and sandbox request now. Build a LenderPort adapter with a mock lender so every other wave proceeds |
| 4 | Surcharge tiers: 8% up to R150 000, 3% above | Unclear if the rate applies to the whole order by size or marginally. At 3% flat above R150 000, roughly R283 000 of materials reaches the R400 000 limit once fees are added | You choose; engine supports both |
| 5 | Labour inside or outside the loan | Full Suite text says materials can use the whole R400 000 with labour paid separately, while the 35% rule builds labour into the quote | Quote model carries financed and non-financed components separately |
| 6 | SVR and RAS together | SVR is capped at 0.8% in vouchers, RAS pays 0.5% to 1.2% in cash. Can one sale earn both? CPA rules on vouchers (validity period) and SARS treatment of affiliate cash also apply | One reward per referral event by default; counsel to confirm voucher and tax rules |
| 7 | Influencer content and affiliate promotion | Advertising disclosure and misleading-claim rules apply; credit promotion has extra limits | Mandatory disclosure label and moderation queue |
| 8 | Supabase Auth with D1 data | Identity in one system, business data in another | Keep Supabase Auth as specified; store only user ID and consent flags in D1; document the exit path to self-hosted auth |
| 9 | Search: Typesense or Cloudflare-native | Typesense needs a server, against the Workers-only cost goal | Start with D1 full-text search for 12 000 SKUs; add Typesense only if latency or relevance demands |
| 10 | Hono versus NestJS | Besbpo standard is NestJS; Workers favour Hono | Hono on Workers for the API; NestJS only for any off-Workers service, sharing the same package contracts |

Smaller items to confirm: the spelling "turkey" in the blueprint is read as "turnkey"; section numbers 14.7.9, 17.1, 23.8, 36 and 39.16 are duplicated; the R30 000 minimum is both a guideline and an eligibility message, so the engine treats it as a soft warning, not a hard block.

## System architecture

CSMS is a modular monorepo on Cloudflare: Astro front ends with Tailwind and Alpine.js (or HTMX), one Hono API on Workers, D1 for records, R2 for files and PDFs, Supabase Auth for identity and Resend for email.

*Diagram: Every front end calls one Workers API; all rules live in shared packages (CSMS platform architecture · 3 apps, 1 API, 6 outside services)*

Each front end talks only to the API; the API calls shared packages that hold every business rule; external services sit behind ports so any of them can be swapped or mocked.

**Monorepo layout**

```text
apps/    web (shopper)  admin  portal  api
packages/ cards  pricing  affordability  credit  rewards
          catalogue  quotes  notify  bot  ui  config  testkit
ports/    lender (Nedbank + mock)  auth  mail  maps  pickup
docs/     architecture  registry  agentic-rules  adr
```

**Data ownership**

- The core storefront owns catalogue master data and policy text; CSMS receives them through a signed sync (events plus a nightly reconciliation) so all three sites stay consistent. CSMS owns its own uplifted prices, cards, applications, rewards and projects.
- The landing site, CSMS and storefront share design tokens and a content API, so policy and company details update everywhere at once.
- credit.aggregated.besbpo.co.za sits under the corporate domain; sessions are CSMS-only by design (isolated accounts), with a single clearly labelled link out to the storefront.
- Analytics (Cloudflare, Microsoft Clarity) and the custom CRM read from an event stream, never from the transactional tables directly.

## Core engines

Five engines hold the business logic. Each is a pure, tested TypeScript package with no UI dependency, so the same rules run in the feed, the admin panel, the bot and the quotation reader.

**1. Card engine.** One schema covers Product, Bundle, Combo and Full Suite cards. A card holds line items, quantity rules by unit (sheets, bricks, tonnes, m²), optional labour, and a rule set (required companions, ratios, bounds). Drag-and-drop and typed requests both produce the same operations: add, remove, swap, resize, scale to area.

**2. Collateral realignment.** When a shopper edits a bundle inside a combo, a deterministic rule engine recalculates dependent quantities (tiles to grout and spacers, roof area to sheets, timber and fixings) and warns about gaps or overspend. It starts rules-based, using expert-authored ratios per project type, and learns weights from accepted edits later.

**3. Pricing and fee engine.** One function builds every quote, so the PAC, invoice, calculator and Nedbank payload always agree:

```latex
Financed = \left( (V + L)\,(1 + s) + F \right)(1 + p)
```

V is materials after the CSMS uplift (4% to 16% above Retail Walk-in), L is labour (35% default), s is the facilitation surcharge, F is the R599 consultation fee and p is the 1.5% processing fee. The blueprint's example (10 000 clay stock bricks, R38 600, s = 8%) gives R42 921.30, of which R4 321.30 is platform revenue. Whether L sits inside the surcharge base is decision 4 and 5 above; the engine takes both as configuration. Every fee and uplift is a versioned rule, never a constant in code.

**4. Affordability engine.** A calculator turns amount, term (6 to 72 months) and Nedbank's published rate into an indicative monthly instalment, shown live in the PAC. The credit wishlist adds a preliminary, self-declared affordability view and always carries the statement that it is theoretical and only Nedbank assesses affordability.

**5. Credit orchestration (state machine).** Every application moves through fixed states, and every transition is logged and sent to the admin panel and the customer:

1. Draft PAC, then Quoted (invoice PDF issued)
2. Submitted to Nedbank through the LenderPort
3. Pending, then Approved or Declined
4. Approved leads to Funded (funds reach Besbpo), then Fulfilment
5. Declined offers a choice: adjust and reapply, or take the cash and EFT invoice
6. Cancelled and Expired states close abandoned quotes

Two entry paths feed this one machine: a PDF invoice or quotation uploaded by the shopper (read by the quotation reader into a PAC), and a PAC built natively in CSMS. The Nedbank connection sits behind a LenderPort interface, with a mock lender for development and testing.

## Experience architecture

The interface is a Pinterest-style masonry feed with chat-bubble content, built on cards. It must feel native to Facebook, Instagram and X users while staying on the Aggregated Aggregates look, which you will supply.

**Shell, on every screen**

- Header and search, with location chip and PAC counter
- Shopping Process Summary Banner directly under the header: a split infinite carousel stating that this is credit, Nedbank-powered, R30 000 to R400 000 over 6 to 72 months, for permanently employed salaried applicants
- Collapsed-by-default footer with all legal links, group details and social icons
- Floating assistant bubble, cookie consent, announcement bar

**Main surfaces**

| Surface | Purpose |
| --- | --- |
| Sales Timeline (home) | Regional trending projects, influencer posts, sales-team posts, ads, project cards |
| Designation panes | Five panes (Building Materials, Decor and Furniture, Energy, Appliances, Electronics), same card and drag-and-drop model |
| Card detail sheet | What the shopper gets, editable items, price, monthly estimate |
| PAC | Working canvas, live totals, labour toggle, realignment warnings |
| Checkout Affordability | Review, consent, Nedbank hand-off, result |
| Post-sale roadmap | Interactive how-we-deliver timeline after approval |
| Services and Turnkey | Priced services, presentation slides, case studies |
| Coverage and Turnaround | Town search, map, delivery partners, 2 to 14 day explanation |
| Profiles | Shopper, influencer, supplier pages, follow lists |
| Account | Applications, wishlist, SVR, affiliate earnings, projects, settings |

**Mapping the 135-page catalogue.** Keep the catalogue as the compliance and completeness checklist, but build CSMS around reusable templates:

- Reused as designed: account, legal and policy pages (37 to 51), support (52 to 62), error and status pages (82 to 95), payment and verification states (96 to 105), returns and post-purchase (74 to 81).
- Re-imagined for CSMS: homepage becomes the Sales Timeline; PLP and PDP become the Product Class card and spec sheet; cart becomes the PAC; checkout becomes Checkout Affordability; payment pages become credit-decision states; store locator becomes the coverage map.
- Skipped or deferred: standard gift cards, compare-products and seller marketplace pages unless a blueprint module needs them; the storefront link covers cash payments.
- Added by the blueprint and missing from the catalogue: PAC, card builder, affordability calculator, credit wishlist, quotation upload, project portals, influencer and supplier profiles, SVR wallet, affiliate dashboard, ad manager.

Each page is tracked in the governed page registry from the catalogue (ID, route, auth, SEO, CMS-editable, owner, status), which I will generate as the first Wave 1 artifact.

Responsive targets: phone, tablet, desktop, TV and foldable layouts from one card grid driven by container queries, so widths from a foldable to a 4K screen reflow without separate designs.

## Growth and community systems

Three reward and revenue systems share one event ledger, so a sale can be traced to who shared it, who referred it and which ad preceded it.

| System | Who | Reward | Paid as | Applies to |
| --- | --- | --- | --- | --- |
| Social Volt Rewards (SVR) | Any shopper sharing a card | 0.8% of the referred sale, at SVR8 per R1 (R50 000 combo gives R400, shown as SVR3200) | Platform-locked Purchase Vouchers | Bundles, combos, full suite and products shared |
| Referral Affiliate System (RAS) | Registered affiliates | 0.5% to 1.2% of sale price (R100 000 funded sale at 1.2% pays R1 200) | Cash, monthly, within 21 working days after month end | All products and services |
| Ad system | Brands, suppliers, Besbpo | Ad slot revenue; house ads fill unsold space | Invoiced | Timeline, panes, search, cards |

**Rules the ledger enforces**

- A reward event is created only when a referred customer signs up and the Nedbank-funded sale completes; nothing accrues on clicks or applications.
- Self-referral, duplicate devices, shared bank accounts and burst patterns are flagged for human review before any payout.
- RAS payouts run from a month-end close, with a hold window for cancellations, bank-detail verification and tax records.
- SVR is a closed-loop voucher: no cash-out, no transfers, with a clear balance and expiry statement agreed with counsel.
- Affiliates get ready-made marketing cards (copy, images, tracked links) and a dashboard of clicks, sign-ups, funded sales and earnings.

**Social identity.** Any shopper can switch on influencer mode to get a public profile and followers. Suppliers (300+ today, 1 000+ planned) get official pages with product support. Reviews use heart reactions and comment-style posts; only accounts with an approved credit purchase can review. Supplier pages cannot link out to buy elsewhere; the only exits are credit here or the core storefront.

**Ad formats.** Sponsored cards in the feed, premium fixed slots, banner slots under the header and in panes, sponsored project bundles (for example a R50 000 painting bundle with materials and labour), and sponsored search suggestions. A self-serve ad manager lets suppliers book, upload creative and see results; every ad is labelled and moderated.

## Services and project portals

Services turn a financed material sale into a managed project, and they are the main trust differentiator.

- **Priced services catalogue.** Architectural drawings, plumbing, building, finishes, demolition, earthmoving and more, each with an indicative price, a build-your-own quote option, or a request to the sales team. Labour defaults to 35% of materials, shown separately from professional fees (5% to 22%), approvals (1% to 5%) and contingency (5% to 15%).
- **Quotation upload.** A sales-team quotation PDF is read by the quotation reader (layout parsing, then rules, with human confirmation) into a pre-filled PAC and application.
- **Locked-in services.** Funds land in the Besbpo account, and only Besbpo pays contractors. Contracts follow JBCC, GCC, NEC or FIDIC as fits the project.
- **Admin project portal.** Inception to handover: budget breakdown before work starts, task and phase plans, documents, site updates, supplier payments, messaging and notifications.
- **Client project portal.** Read-only transparency layer: phases, roadmap, progress, payments made on the client's behalf, invoices, contracts and certificates in one repository.
- **Small works marketplace.** Installers bid for small jobs (for example fitting a bathroom set) on a shared-resource basis, like Uber for small works.
- **Maintenance subscriptions.** Pool cleaning, drains, roofs, paint, garden and lawn care (Garlaws), electrical and solar upkeep, billed monthly or quarterly.
- **Turnkey section.** A sales presentation with slides and case studies on the cost and risk of unmanaged contractors, covering design, financing, materials, build and handover.

The project portals are a separate bounded module from the shop so they can ship in a later wave without touching checkout.

## AI and agent layer

The blueprint asks for a system-aware, product-aware, context-aware shopping bot built on automation rather than a paid LLM subscription. The design is a layered engine where each layer is cheap and deterministic first:

1. **Intent and entity parser.** Rules, keyword and phrase dictionaries, and a South African building vocabulary (IBR, stock bricks, pavers, ready-mix) turn typed requests into structured card operations.
2. **Catalogue retrieval.** Full-text search plus class and spec filters over the 12 000+ SKUs; returns cards, not paragraphs.
3. **Project planner.** Uses the card engine's rule sets to propose bundles from area, budget and project type.
4. **Context memory.** The PAC, region, designation and recent views are the conversation state.
5. **Handover.** Anything unresolved opens a human thread with the sales team; real-time chat mixes agents and staff.
6. **Optional model adapter.** An interface for a small hosted or self-hosted language model, off by default and metered, so quality can improve later without changing the product.

Agent orchestration covers background jobs: quotation reading, fraud signals, lead scoring, notification timing, catalogue syndication, and sales-timeline ranking from three inputs (tracking, research data, sales data). Every automated action is logged with its inputs, and anything touching money or credit decisions requires a human or Nedbank outcome.

## Security, privacy and compliance by design

Security is a Wave 0 deliverable, not a final step. This product handles identity, credit data and cash payouts, so the controls below ship with the first login screen.

- **Data minimisation.** The platform holds only what Nedbank's application needs, with each field tagged by purpose, lawful basis and retention period (POPIA). Sensitive documents go to R2 with short-lived signed links and field-level encryption for ID and income data.
- **Consent ledger.** Location, marketing, credit data sharing, social sharing and cookies are separate, timestamped, revocable consents. Location detection never starts before consent (the blueprint's location-consent work carries over).
- **Access control.** Roles for customer, affiliate, influencer, supplier, sales agent, project manager, finance, admin; least privilege, audit log on every admin read of customer data, step-up login for payouts and exports.
- **API protection.** Schema validation on every route, rate limits per user and IP, signed webhooks from Nedbank, idempotency keys on all money and credit calls, CSRF and content security policy, bot challenge on sign-up and referral links.
- **Fraud controls.** Referral abuse scoring, duplicate identity and device checks, tamper-proof quote hashes so an invoice cannot be altered between quote and application.
- **Compliance by page.** POPIA notice, PAIA manual, cookie policy, CPA and ECTA disclosures, returns, delivery and dispute pages from the 135-page catalogue, with the supplier identity shown on every page and the three required statements: Nedbank is the lender, assessments here are theoretical, Besbpo is not a financial adviser.
- **Records.** Every price, fee rule, consent text and policy version is stored with effective dates so any past order can be reproduced.

Communications: each successful sale triggers the email stating that repayment is between the client and Nedbank, and that Aggregated Aggregates delivers goods and services under the invoice and contract. The blockchain records idea from the prototype stays out of version one, as the blueprint says.

## Delivery system

The build runs as Human-in-the-Loop Agentic Development (HITLAD): agents write code, tests and docs; a human approves every merge. Work is organised as Phases, then Waves, then Tasks, linear where possible.

**Roadmap**

| Phase | Waves | Outcome |
| --- | --- | --- |
| 0 Foundation | W0 governance and design system; W1 scaffold, auth, catalogue sync, page registry | Running monorepo, CI, deploy pipeline, login, synced catalogue, Pinterest feed shell |
| 1 Credit shop | W2 cards and PAC; W3 pricing, calculator, invoices; W4 LenderPort, Checkout Affordability, status tracking; W5 coverage, notifications, legal pages, sales admin | A shopper can build a project and apply for Nedbank credit end to end (mock lender until the sandbox is live) |
| 2 Social and growth | W6 timeline, reviews, profiles; W7 SVR, RAS, payouts ledger; W8 ads, shopping bot | Community and acquisition engines live |
| 3 Services | W9 services catalogue, quotation reader; W10 project portals, small works, maintenance | Credit-funded projects managed in-platform |
| 4 Hardening | W11 analytics intelligence, load and security audit, accessibility, launch readiness | Production release |

**Rules every agent follows**

1. Branch per task named by phase, wave and task number (for example W03-T012-pricing-rule-versions); small pull requests; squash merge to main.
2. Conventional commit messages; pull request template with scope, tests, security notes, LoC and file counts.
3. A pull request cannot merge without the human-approved label and green CI: type check, lint, unit, integration, end-to-end, accessibility, dependency audit, secret scan and bundle-size budget.
4. No feature without tests; money, credit and consent code requires property-based tests and a second reviewer.
5. Every task closes with a file and line-of-code count; every wave closes with a cumulative count and an audit of code, tests, wireframes and third-party API docs against git history, approval labels and missed steps before the next wave opens.
6. Config, secrets and rules never live in code; every external service sits behind a port with a mock and a swap path (Workers to self-hosted Dokploy or Coolify is the documented fallback).
7. Non-core systems (analytics, accounting, CRM) connect through APIs so they can be replaced.

**Size estimate.** Planning figures, accurate to roughly plus or minus 30% until wireframes exist, including tests (about a third of the code):

| Area | Files | Lines of code |
| --- | --- | --- |
| Identity and accounts | 60 | 6 000 |
| Catalogue and search | 90 | 11 000 |
| Cards and PAC | 140 | 22 000 |
| Pricing and fees | 40 | 7 000 |
| Credit and affordability | 110 | 16 000 |
| Fulfilment and coverage | 70 | 9 000 |
| Social layer | 130 | 18 000 |
| Growth engines | 150 | 21 000 |
| Services and project portals | 220 | 32 000 |
| Communication and AI | 130 | 19 000 |
| Back office | 200 | 28 000 |
| Platform, UI kit, pages, infrastructure | 260 | 34 000 |
| **Total** | **1 600** | **223 000** |

## Inputs needed and next steps

**From you**

- [ ] Aggregated Aggregates design aesthetics (palette, type, logo, component look) from the landing site and storefront
- [ ] Decisions 4, 5 and 6 from the risks table (surcharge tiers, labour in or out of the loan, SVR plus RAS)
- [ ] Any Nedbank documentation or contact for sandbox and partner onboarding
- [ ] The Copilot and Manus prototype zip, once you are ready to compare it with this design
- [ ] Attorney introduction for the fee, funds-flow and rewards questions

**What I build next, in order**

1. Page registry spreadsheet from the 135-page catalogue, tagged by module, template, phase and auth
2. Design system model, ready to take your aesthetics: tokens, card anatomy, feed grid, banner, PAC states
3. Wireframes for the Sales Timeline, card detail, PAC, Checkout Affordability and post-sale roadmap
4. Monorepo file structure and scaffold, Agentic Rules file, CI/CD and pull request templates
5. Data model and API contract (OpenAPI) for modules M1 to M5, including the LenderPort and its mock

Tell me which of these you want first; I suggest the design system and wireframes, since they need your visual inputs.
