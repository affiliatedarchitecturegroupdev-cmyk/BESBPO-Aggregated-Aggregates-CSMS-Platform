# CSMS Blueprint Traceability Matrix

Dec 11, 2026 · @Fortune Ndaba, You Can Call Me Fortune.

## Summary

Of 103 requirement groups in the 39 blueprint sections, 65 are built in the prototype, 20 are designed but not yet visible, 13 are thin, 1 is missing and 4 are research tasks nobody has done. Every section has at least some coverage; the weakness is depth, not omission.

| Status | Count | Meaning |
| --- | --- | --- |
| Built | 65 | Works in the prototype |
| Designed | 20 | In the foundation or gap documents, not yet in the prototype |
| Thin | 13 | Mentioned or partly built; something specific is missing |
| Missing | 1 | Not covered anywhere yet |
| Research | 4 | The blueprint asks for research that has not been done |

The clauses are grouped, so one row can cover several numbered clauses (the Clause column says which). Statuses reflect the prototype as published after Wave 4 on 15 December 2026 and the foundation and gap-analysis docs. The matrix is a working list: comment on any row that you think is wrong.

## Sections 1 to 13: Architecture, sales process, accounts, AI and sales management

| Clause | Requirement | Status | Where it lives |
| --- | --- | --- | --- |
| 1.2-1.3 | Credit started from cards in the app | Built | Prototype: cards, PAC, checkout |
| 1.2-1.3 | Credit started from a PDF invoice made by the storefront or online invoicing | Built | Console import reads the sample invoice or pasted lines, checks totals, catalogue matches, price lock, duplicates and the credit range, then a person confirms the lines and a quoted application is created. PDF text extraction remains a production follow-up. |
| 1.4 | Own subdomain, attached to the corporate landing site | Designed | Foundation: architecture |
| 1.5, 1.8-1.10 | Shared brand look; social-app feel based on Pinterest | Built | Prototype and design system |
| 1.6 | Isolated CSMS accounts with sign-up and sign-in | Built | Prototype: sign-in and account (mock) |
| 1.7 | Fits the Nedbank API workflow | Designed | Foundation: lender adapter with mock |
| 1.11 | Drag-and-drop editing of cards | Thin | Prototype edits with steppers and a text box; no dragging yet |
| 1.11.3 | Natural-language plus card selection building the PAC | Built | Prototype: assistant and change box |
| 1.12 | Products with quantity control | Built | Prototype |
| 1.13 | Bundles with optional labour quote | Built | Prototype |
| 1.14, 1.14.2 | Combos, collateral realignment, labour charged separately | Built | Prototype |
| 1.15 | Full Suite with compulsory labour | Built | Prototype: garage template |
| 1.15.1-1.15.2 | Full R400 000 on materials with a binding mandate to hire group builders, labour paid by the customer separately | Built | Prototype: labour inside the loan or paid separately with builder mandate |
| 1.16 | Shopping process banner, split carousel, plain credit message | Built | Prototype (images are placeholders) |
| 1.16.2 | Plain statement: salaried, permanent job, good credit, loan of R30 000 or more | Built | Prototype banner |
| 1.17.1 | Labour at 35% of materials, shown in the quote | Built | Prototype |
| 1.17.2 | Show consultancy (5% to 22%), approvals (1% to 5%) and contingency (5% to 15%) as separate ranges | Built | Prototype: quote builder shows the ranges |
| 1.17.3 | Other labour rates by trade | Missing | No rate table |
| 1.17.4 | Market research on South African labour rates | Research | Not done |
| 1.18 | Hearts as ratings, comment-style reviews for approved buyers only | Built | Prototype |
| 1.19 | Sign-in with X, Facebook, Google, Microsoft | Designed | Foundation: M1 |
| 2 | Technology stack | Designed | Foundation: architecture |
| 2 | Cloudflare Analytics and Microsoft Clarity | Thin | Named in the blueprint, not yet in the architecture |
| 2 | Custom CRM | Built | Prototype: admin and sales console |
| 3 | Integration and shared data with landing site and storefront | Designed | Foundation: M12; sync rules not written |
| 4.4 | Same pricing, inventory, order and permission rules as the storefront | Thin | Principle stated; inventory and order rules not specified |
| 5 | Nedbank visibly the assessor and lender | Built | Prototype |
| 6.1-6.2 | Different sales process that promotes bundles | Built | Prototype |
| 6.3 | Never dictate spend; most deals from R30 000 | Built | Prototype hint below R30 000 |
| 6.4 | Point smaller deals to the storefront payment options | Built | Prototype: tip points to aaggregates.store |
| 6.5 | Affordability calculator | Built | Prototype |
| 6.6 | Checkout Affordability calls the Loans API with pre-filled data | Built | Prototype mock; real API needs Nedbank access |
| 6.7 | Success notification from Nedbank result | Built | Prototype mock |
| 6.8 | Interactive roadmap after a sale | Built | Prototype |
| 7 | POPIA-compliant data capture | Designed | Foundation: security |
| 7.1 | Smart data analysis for sales and management | Built | Console: reports view (sample funnel) |
| 8.1, 8.4 | Account creation and management of personal and delivery details | Built | Prototype: account and settings |
| 8.2-8.3 | Resend email invites; organic, sales-team and link onboarding | Built | Prototype: invites |
| 9 | Modular, secure APIs | Designed | Foundation: monorepo |
| 10 | Trust, fraud prevention, localisation | Thin | Trust built in; fraud rules not written |
| 11.1-11.5 | Pinterest-style layout, header, hero, search, cards plus chat bubbles | Built | Prototype |
| 11.6 | Extensive footer, collapsed by default | Built | Prototype |
| 11.7 | Desktop, mobile, TV, smart glasses, foldables | Thin | Responsive prototype; large-screen and foldable not tested |
| 12.1-12.2 | Cost-effective agent orchestration | Designed | Foundation: AI section |
| 12.3 | Shopping bot built on automation, not an LLM subscription | Built | Prototype: rule-based assistant |
| 13.1-13.2 | Sales console for approved and declined orders and deal values | Built | Console prototype |

## Sections 14 to 26: Products, pricing, ads, rewards, social and services

| Clause | Requirement | Status | Where it lives |
| --- | --- | --- | --- |
| 14.1-14.3 | Product Class Model: class headline image, named products, spec text | Built | Prototype: shared class images, named products, spec text |
| 14.4-14.5 | Products as text cards; share to WhatsApp, Facebook, X, Instagram | Built | Prototype |
| 14.6 | All products priced; add-to-quote not the default | Built | Prototype |
| 14.7-14.7.1 | 12 000+ product catalogue, syndicated with the storefront | Designed | Foundation: M2; prototype has about 60 demo products |
| 14.7.2-14.7.3 | Headline and best-selling groups across the designations | Thin | Catalogue tab ranks headline products; scores are sample until research |
| 14.7.4-14.7.5, 14.7.7 | Placement and bundle structure led by research (Stats SA, JSE companies) | Research | Not done |
| 14.7.6 | Founder headline products: IBR, timber, steel, bricks, pavers, cement, aggregates, ready-mix, face bricks, concrete tiles, aluminium windows and doors | Built | Prototype: face bricks, concrete tiles and doors added |
| 14.7.8-14.7.9 | Three pillars: tracking algorithm, research, sales data | Designed | Foundation: growth section |
| 14.7.9, 14.7.12 | Five designation panes, building materials first | Built | Prototype: Energy, Appliances and Electronics tabs have products |
| 14.7.13-14.7.16 | New Electronics and Energy catalogues, 12 000+ products overall | Thin | About 40 sample products; 12 000+ is a content track |
| 14.8-14.11 | CSMS prices 4% to 16% above storefront | Built | Prototype uplift slider |
| 14.12 | Pricing and product data to follow | Designed | Waiting on your data |
| 15 | Application status tracking from the Nedbank API, synced to admin | Thin | Mock states in the prototype; admin sync not designed |
| 16.1, 16.4-16.5 | Ads on the timeline that finish whole projects | Built | Prototype: sponsored paint bundle |
| 16.2-16.3, 16.6 | Sell ad slots to suppliers, interactive and premium fixed slots | Built | Console: ads and moderation |
| 17.1 | Products calculator | Built | Prototype: seven size-driven templates |
| 17.1 | Affordability calculator | Built | Prototype |
| 17.1 | Location detection | Thin | Town picker, not detection |
| 17.1 | Delivery coverage map | Thin | Demo list; map is a placeholder |
| 18 | Standard South African pages: cookie, POPIA, returns, privacy, PAIA, FAQ, contact, about, hire, trade, partners | Designed | 135-page architecture; prototype only has a footer |
| 19.1-19.2, 19.4-19.6 | Company details and contacts | Built | Prototype footer |
| 19.3 | Social icons: Facebook, Instagram, X, LinkedIn, TikTok, YouTube, Behance, WhatsApp | Built | Prototype footer |
| 20.3-20.5 | Surcharge, R599 fee, 1.5% fee, worked example R42 921.30 | Built | Prototype; the fee needs the orchestration label |
| 20.7 | 8% to R150 000, then 3% to R400 000 | Built | Prototype; whole-order or marginal still open |
| 21 | Nedbank Loans API, R400 000, 6 to 72 months | Designed | Foundation; needs Nedbank API access |
| 22.2-22.4, 22.8 | SVR earned on shares, 0.8%, R1 = SVR8 | Built | Prototype share sheet |
| 22.5-22.6 | SVR redeemed as Purchase Vouchers in a separate purchase flow | Built | Prototype: voucher shop |
| 22.2 | Rewards law compliance for SVR | Designed | Gap analysis: legal review |
| 23.1-23.8 | RAS cash commission, monthly payout, statement | Built | Prototype: rewards, statements; console payout run |
| 23.12 | Ready-made marketing cards for affiliates | Built | Prototype: marketing cards |
| 23.10, 23.13 | Affiliate fraud and abuse rules | Designed | Gap analysis: Money out |
| 24.1-24.4 | Influencer mode, public profile, follows | Built | Prototype: creator profile and follows |
| 24.5-24.7 | Official supplier pages, Facebook-style | Built | Prototype: supplier page |
| 24.8 | No supplier circumvention | Designed | Supplier agreement clause 9 |
| 25 | Sales Timeline: regional trends, influencer posts, sales-team blogs | Built | Prototype feed and posts |
| 26.1-26.3 | Priced services catalogue with quote builder and manual quote upload | Built | Prototype: quote builder and quotation upload (simulated read) |

## Sections 27 to 39: Turnkey, portals, delivery, notifications and closing

| Clause | Requirement | Status | Where it lives |
| --- | --- | --- | --- |
| 27.1-27.3 | Turnkey section with sales presentation and slides | Built | Prototype: turnkey slides; case studies are placeholders |
| 27.4 | Research and case studies on unmanaged contractors | Research | Not done |
| 28 | Project management admin portal, inception to handover | Built | Prototype: admin project portal |
| 29 | Client project portal: phases, payments, documents, budget before work | Built | Prototype: client project portal |
| 30 | Small works marketplace, like Uber for small works | Built | Prototype: small works marketplace |
| 31 | Maintenance and support subscriptions | Built | Prototype: maintenance plans |
| 32 | Customer settings and preferences with limits | Built | Prototype: settings and preferences |
| 33.1-33.4 | Localisation and 2 to 14 day turnaround messaging | Built | Prototype coverage page and roadmap |
| 33.2 | Local-suppliers message: 300+ now, 1 000+ planned | Built | Prototype: coverage page |
| 34 | Pargo pickup option at checkout for qualifying products | Thin | Mentioned; no pickup selection with eligibility rules |
| 35.1-35.4 | Coverage map using OpenStreetMap, searchable towns | Thin | Demo towns; real map not integrated |
| 35.5 | Research on the best delivery partners nationally | Research | Not done |
| 36.1-36.3 | Credit wishlist with preliminary assessment and disclaimer | Built | Prototype |
| 36.4-36.6 | Hybrid in-app and Resend notifications; transactional email set | Built | Prototype: alerts centre; email preview |
| 36.7 | Email saying Aggregated Aggregates is not part of the loan repayment | Built | Prototype: confirmation email preview |
| 37.1-37.3 | Cash and EFT fallback after decline with cash invoice | Built | Prototype |
| 37.4 | Invoices generated without human oversight | Designed | Foundation: M11 |
| 38 | Human plus agent real-time chat with notifications | Thin | Bot only; human hand-off not built |
| 39.1 | Extra libraries beyond the core stack | Designed | Foundation: architecture |
| 39.2-39.3 | HITLAD rules and file and line-of-code estimate | Designed | Foundation: delivery system |
| 39.4 | Security built in from the start | Designed | Foundation: security |

## Missing and research items, ranked

The first two items change how credit applications work, so they come before anything else. Research tasks can be done by Claude from public sources, then checked by you and a quantity surveyor.

| Rank | Item | Clause | Why it matters | Suggested next step |
| --- | --- | --- | --- | --- |
| 1 | Full R400 000 on materials with a binding builder mandate | 1.15.1 | A second way to fund Full Suite projects; needs a mandate agreement and a screen | Add a labour mode to the Full Suite card and draft the mandate agreement for a lawyer |
| 2 | Credit from a PDF invoice | 1.2-1.3 | One of the two entry routes in the architecture, and the one sales staff are likely to use first | Design the invoice import and its checks in the console and the app |
| 3 | Electronics and Energy catalogues | 14.7.13-14.7.16 | Two of five designations are empty; the 12 000+ product target depends on them | Content track: structure, classes, then supplier data |
| 4 | Labour rates by trade, and the research behind them | 1.17.3-1.17.4 | Every template with labour uses a rate; 35% is only the default | Research task, then QS validation |
| 5 | Research-led product placement | 14.7.4-14.7.5 | Sets what the feed shows first | Research task using Stats SA and JSE company data |
| 6 | Purchase Voucher checkout for SVR | 22.5-22.6 | Without it SVR cannot be spent | Design the voucher flow with the legal review of voucher expiry |
| 7 | Delivery partner research | 35.5 | Backs the coverage claims and the 2 to 14 day promise | Research task, then supplier agreements |
| 8 | Turnkey page and case studies | 27.1-27.4 | The sales presentation for the whole value chain | Write after the portals are designed, so it shows real screens |
| 9 | Affiliate marketing cards | 23.12 | Helps affiliates promote without inventing claims | Design with the affiliate dashboard |

The 25 thin items are mostly polish or wiring (social icons, supplier messaging, public profiles, the products calculator). They are listed in the tables above and can be scheduled into the build waves.
