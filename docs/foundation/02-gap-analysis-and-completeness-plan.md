# CSMS Gap Analysis and Completeness Plan

Dec 7, 2026 · @Fortune Ndaba, You Can Call Me Fortune.

## Summary

The core model holds up; what is missing is completeness underneath it. The garage example is the symptom of a bigger gap: a bundle, combo or Full Suite is only as good as the list of parts inside it, and a shopper without a technical adviser cannot spot what is absent. Ten gaps matter most, in order of risk to the first version.

| # | Gap | What fixes it | Section |
| --- | --- | --- | --- |
| 1 | Project templates are thin: the garage has no door, motor, slab mesh, membrane, electrics, ceiling or storage | A project completeness engine: expert-authored templates with Essential, Recommended and Optional tiers | Completeness engine, Garage template |
| 2 | Nothing defined for cancelling after Nedbank has funded | Cancellation and unwind workflow agreed with Nedbank before launch | Money and risk |
| 3 | Stock-outs, price movement and quote validity after approval | Price-lock window, substitution rules, supplier stock confirmation before submitting | Money and risk |
| 4 | Product images: none today, 12 000 SKUs to cover | Image-optional cards with admin-managed backgrounds and a coverage dashboard | Images |
| 5 | Product records lack pack sizes, dimensions, weight, lead time, compatibility | A richer product data model, filled in priority order | Product data |
| 6 | Services lack compliance gates: approvals, engineer sign-off, electrical certificates | Gates that block work and release of funds until documents exist | Compliance and platform |
| 7 | No supplier portal, procurement or order splitting by supplier | Back-office modules for supplier orders, proof of delivery and payment release | Operations |
| 8 | No pre-application help: eligibility check, documents, co-applicant | A soft pre-check and document checklist before Checkout Affordability | Customer journey |
| 9 | Social leads arrive on WhatsApp, which the blueprint treats only as a share button | WhatsApp as a first-class channel: notifications, hand-off to sales, lead attribution | Customer journey, Operations |
| 10 | Weak connections and load shedding on the buyer's side | Offline-tolerant PWA, light pages, saved projects that survive power cuts | Compliance and platform |

Everything below stays inside the blueprint's fundamentals: credit-only, Nedbank-powered, card and PAC based, social. These are additions that make the foundation complete, not changes of direction.

## Project completeness engine

The prototype's card engine knows one primary item and a few dependants (tiles drive adhesive and grout). That scales to simple bundles but not to a garage with 15 trades and 100 line items. The fix is a project template: a structured, versioned list of everything a project needs, written once by an expert and reused by cards, the assistant, quotes and labour estimates.

**What a template holds**

- **Zones.** Site and base, structure, envelope, openings, services, finishes, storage and fittings, consumables and hire, documents and approvals, labour.
- **Lines by product class, not SKU.** A line says "damp-proof membrane" and the engine picks a SKU by grade, availability and price. This fits the Product Class Model and survives catalogue changes.
- **A tier on every line.** Essential (the project fails or fails inspection without it), Recommended (most buyers regret leaving it out), Optional (upgrade or convenience).
- **A quantity rule.** Formula from project drivers such as area, perimeter, volume, openings and span, plus waste factor and pack rounding.
- **Good, Better, Best defaults** per line, so budget shapes the pick without the shopper choosing 80 products.
- **Relationships.** Requires, excludes and ratios (a motor requires a power point; a sectional door requires tracks and springs).
- **Triggers.** Which trade labour, which compliance document and which lead time each line brings.

**How it behaves for the shopper**

| Tier | In the headline price | Shopper can remove it? |
| --- | --- | --- |
| Essential | Yes | Only with a clear warning and a note on the PAC that the project may not pass inspection |
| Recommended | Yes, ticked by default | Yes, with a one-line reason shown |
| Optional | No | Can be added; shown as upgrades |

The card shows a completeness meter (Essentials covered, Recommended covered) and "Did you forget?" prompts when something relevant is missing. A short project wizard asks only what changes quantities: size, wall type, roof type, number of doors, whether power is available. The same template feeds the assistant, so "build me a double garage" returns a complete, adjustable project, not a short list.

**Who writes them and how they stay trustworthy**

- A quantity surveyor or experienced builder writes and signs off each template; engineers review structural lines.
- Each template carries a validated-by name, date and version; unvalidated drafts are visible only to staff.
- The admin panel gets a template editor with change history, a test calculator, and a price impact preview before publishing.
- Completed projects feed back actual quantities and sales-team corrections so templates improve.

**What it replaces in the build.** The prototype's primary and dependants rules become a general rule engine with formulas. The card, PAC, assistant, quotation reader and labour estimator all read the same templates, so completeness is solved once.

## Double garage reference template

Assumptions to confirm: a 6 m by 6 m double garage, single storey, masonry walls, concrete slab, pitched roof, two sectional doors, one pedestrian door and two windows. The prototype's garage covers walls, slab concrete, roof and windows only, which is roughly a third of what a finished garage needs. Quantity logic is indicative; a quantity surveyor must validate every line before it is published.

| Zone | What belongs in it | Tier | Quantity driver or note |
| --- | --- | --- | --- |
| Site and base | Clearing and levelling, compacted graded sub-base (G5), termite pre-treatment | Essential: sub-base. Recommended: termite treatment | Area times layer depth; compaction plant is a hire line |
| Foundation | Strip footing concrete, footing reinforcing bars, formwork, spacers | Essential | Perimeter times width times depth, per engineer's detail |
| Slab | Damp-proof membrane under the slab, reinforcing mesh with spacer chairs, ready-mix concrete, edge shuttering, joint filler, curing compound | Essential: membrane, mesh, concrete. Recommended: joints, curing | Slab area plus overlap for mesh and membrane; concrete is area times thickness plus waste |
| Walls | Bricks, mortar or pre-mix, brickforce reinforcing, damp-proof course, lintels over every opening, ring beam steel, wall ties if cavity | Essential | Wall area less openings; brickforce at set course intervals; damp-proof course equals the perimeter |
| Plaster and paint | Plaster sand and cement, primer, undercoat, exterior and interior paint | Recommended | Wall area on both faces |
| Roof structure | Engineered trusses or timber, wall plates, battens, hurricane straps and clips, fascia, bargeboards | Essential | Span, pitch and spacing; engineer certification where required |
| Roof covering | Sheets or tiles, ridge caps, flashings, fixings, underlay or sisalation, insulation | Essential: covering, flashings, fixings. Recommended: underlay, insulation | Roof area from plan area and pitch |
| Rainwater | Gutters, downpipes, brackets, stormwater connection | Recommended | Eave length and downpipe count |
| Ceiling | Ceiling boards, brandering, cornice, insulation, access hatch | Recommended | Floor area |
| Doors and openings | Two garage doors with tracks and springs, motors with remotes, pedestrian door and frame, locks, windows, burglar bars, weather seals | Essential: doors, frames, windows. Recommended: motors. Optional: battery backup | One motor per door sized to door weight; backup matters with load shedding |
| Electrical | Distribution board, breakers, earth leakage, cable, conduit, sockets, switches, lights, outside security light, power point for each door motor | Essential: board, circuits, lights, sockets. Optional: EV charger point, solar-ready conduit | Count of points; a certificate of compliance from a registered electrician is mandatory |
| Floor finish | Sealer or epoxy coating, driveway apron, threshold, floor drain | Recommended: sealer. Optional: epoxy, drain | Floor area |
| Storage and built-ins | Wall racking, workbench, tool cabinet, pegboard, overhead storage racks, hooks | Optional | Per metre of free wall; sold as Good, Better, Best packs |
| Safety and security | Fire extinguisher, smoke detector, alarm, camera, lock sets | Recommended: extinguisher, detector. Optional: alarm, camera | Count |
| Hire and consumables | Concrete poker or mixer, compactor, scaffolding, props, skip bin, protective gear | Recommended | Duration based, priced per day or week |
| Documents and labour | Plans and municipal approval, engineer sign-off on roof, electrical certificate of compliance, builder, electrician, door installer | Essential | Labour at 35% of materials as the default; professional and approval fees quoted separately |

**Three consequences for the product**

- The Full Suite card needs **packs inside the suite**: Storage pack, Security pack, Door and motor pack, each adjustable and each with its own Good, Better, Best picks.
- Several lines are **services, not products** (compaction, electrical certificate, approvals), so templates must mix goods, labour and documents on one quote.
- The R400 000 ceiling bites earlier once these lines are added, so the card should show which tiers fit inside the limit and which would need cash.

## Other headline projects: what is usually missing

Each project below needs a template like the garage. This list is the starting brief for the quantity surveyor; the prototype covers only the first column.

| Project | Covered in the prototype | Typically missing |
| --- | --- | --- |
| Roofing | Sheets, purlins, screws | Trusses and wall plates, hurricane clips, underlay and insulation, ridge caps, flashings, valley and barge detail, fascia, gutters and downpipes, sealants and washers, skylights, scaffolding hire |
| Kitchen | Floor tiles, paint | Cabinets and built-ins, worktops, sink and taps, hob, oven, extractor, waste and isolation valves, electrical points, lighting, wall tiling and splashback, ceiling, handles, appliances |
| Bathroom | None | Toilet, basin, bath or shower, taps and mixers, waterproofing membrane, fall screed and floor drain, extractor fan, tiles and adhesive, mirror and rails, ceiling, plumbing and electrical certificates |
| Second dwelling | None | Foundations, slab, walls, roof, windows, doors, ceiling, electrical board and circuits, plumbing and drainage, sewer or septic connection, geyser, kitchen and bathroom packs, finishes, plans, engineer, approvals, municipal connection fees |
| Swimming pool | None | Shell, excavation, pump, filter, plumbing, chemicals, cover, safety barrier, electrics, surround paving, heating, water delivery, approvals |
| Paving and driveway | Pavers, bedding sand | Sub-base compaction, edge restraints and kerbs, geotextile, jointing sand, falls and drainage, sealer, plate compactor and saw hire |
| Fencing and boundary walls | None | Posts, panels or mesh, rails, concrete for posts, gates, gate motor, electric fence energiser and wire, fixings |
| Solar and backup power | None | Panels, inverter, batteries, mounting, DC cabling and isolators, surge protection, board changes, battery rack, monitoring, electrical certificate, municipal registration where the area requires it |

Build templates in order of how often your social leads ask for them, starting with the products you named as high demand: IBR roofing, structural timber, reinforcing steel, stock and face bricks, pavers, cement, aggregates, ready-mix, roof tiles, aluminium windows and doors.

## Product data gaps

A text-card catalogue lives or dies on the data behind each line. The blueprint covers name, specification and price. Templates, delivery pricing, search and substitutions need more.

| Data group | Fields to add | Needed for |
| --- | --- | --- |
| Units and packs | Sale unit, usage unit, pack size, conversion (for example bags per square metre), minimum order, step, rounding rule | Template quantities, correct pricing, no half-pallets |
| Size and weight | Dimensions, weight, volume, pallet size | Delivery cost, vehicle type, offloading method, Pargo eligibility |
| Fulfilment | In stock or made to order, supplier lead days, delivery regions, offloading needs | The 2 to 14 day promise, turnar allound shown per item |
| Attributes | Standard fields per class: thickness, colour, strength class, SANS standard, finish | Filters, spec cards, comparing like with like |
| Relationships | Requires, works with, alternatives, upgrade, member of pack | Completeness engine, substitutions when out of stock |
| Pricing | Storefront price, CSMS uplift, internal cost, effective dates, source, volume breaks, VAT flag | Price history, quote validity, margin reporting |
| Supplier | Preferred supplier per region, supplier SKU, stock feed, order contact | Supplier orders, proof of delivery, payment release |
| Documents | Data sheets, installation guides, certificates, warranty | Download centre, trust, compliance |
| Compliance flags | Products needing a certificate or registered installer, hazardous goods, transport limits | Compliance gates, delivery rules |
| Search | Synonyms and local names, common misspellings, languages | Finding "chromadek", "stock bricks" or "brandering" first time |
| Lifecycle | Draft, active, discontinued, replacement SKU, data quality score | Safe catalogue changes, import approvals |

**Fill it in priority order, not all at once.** Tier A is every product that appears in a launch template plus the headline products; it gets full data first. Tier B is the rest of the 12 000 and launches with name, specification, unit, weight and price. A data quality score per product drives the admin work queue, and imports run through validation and an approval step so a bad spreadsheet cannot reprice the catalogue.

## Images: image-optional cards

Your instinct is right and it fits the model: build cards that are complete without a photo, and let a photo upgrade a card when one exists. Text cards stay as designed, never an empty frame or a grey placeholder box.

**Three card looks, one rule of precedence**

1. **Photo card.** The product's own image fills the card background, with an automatic dark scrim under the text so the name, spec and price stay readable.
2. **Class image card.** The shared image of the product class, used only where that class opts in (clay stock bricks look alike; paint colours do not). Labelled illustrative.
3. **Text card.** The current typographic card, with a small brand bar motif or class glyph instead of a picture. It is a designed card in its own right.

Precedence is product image, then class image if the class allows it, then text card. Mixed cards sit naturally in a masonry feed because Pinterest-style layouts already expect different heights.

**Admin image manager**

- Upload one image on a product, or drop a folder named by SKU for bulk matching, with a preview of what matched before anything goes live.
- Crop with a focal point so the picture survives different card shapes; sizes are generated automatically and stored in R2.
- Each image records its source (own photo, supplier-licensed, stock), licence and expiry, and who approved it. Nothing is copied from competitor or supplier sites without permission.
- States: none, pending review, live, with replace history.
- A coverage dashboard by department, class and top seller, plus a missing-image queue ranked by views and sales, so effort goes where shoppers actually look.
- Suppliers on official supplier pages can upload their own pack shots to their products, which staff approve.

**Rules that protect trust**

- A product image must show the actual product. A wrong stock photo of a brick or sheet is a misleading description under consumer law, so stock sites (Unsplash, Pexels, Pixabay) are for banners and lifestyle imagery only.
- Every image gets alt text from the product name and a text-contrast check against the scrim.
- Loading is light for expensive mobile data: lazy loading, small sizes first, and a dominant-colour blur-up instead of a blank box.

**Sourcing order**

1. The 13 headline products from your blueprint and every product inside the first launch templates.
2. One class image for each of the 125-plus categories, where the class opts in.
3. Supplier-submitted pack shots as suppliers join.
4. The long tail stays text-only until traffic data says an image would pay for itself.

This changes the blueprint's Product Class Model slightly: a class image becomes an optional fallback, not the only image a product can have. The prototype can add the photo-background card look as soon as you have a handful of real images to test with.

## Customer journey gaps

The blueprint covers building a cart and applying. Two stretches are thin: everything before the application, and everything after Nedbank says yes.

**Before the application**

| Gap | Why it matters | Proposed fix |
| --- | --- | --- |
| Applicants do not know what Nedbank will ask for | Drop-off at the application step | A "what you will need" checklist before Checkout Affordability, confirmed with Nedbank, with no scoring or advice from us |
| Documents and data handling | Whether we collect documents or Nedbank does decides our POPIA duties and screens | Decision for the Nedbank talks; the design supports either a hosted Nedbank step or our own secure upload |
| Co-applicants | Couples often buy together | Support if Nedbank's process allows it; otherwise say so plainly |
| One cart only | People compare options and involve family | Several named projects (Kitchen v1, v2), duplicate, and share a view-only link with a partner |
| No sizing help | Wrong quantities mean wrong totals | Calculators for area, roof, concrete, bricks and paint; a measuring guide; upload plans for the quotation reader |
| Pages lost on a weak connection | Data is costly and power cuts happen | Autosave every PAC change; resume on any device after sign-in |
| English only | KwaZulu-Natal and national reach | English first; isiZulu and Afrikaans for key screens once the content is stable |

**After the decision**

| Gap | Why it matters | Proposed fix |
| --- | --- | --- |
| Delivery details | Heavy materials need site access and offloading | Site contact, access notes, offloading needs, delivery windows, and a lock on the address after approval |
| Proof and problems | Disputes over shortages and damage | Proof of delivery with photo or signature; a report-a-problem window; partial deliveries tracked per supplier |
| Order tracking per supplier | One PAC becomes many shipments | A tracking page with each shipment, supplier and expected date |
| Top-ups | Someone needs 20 more sheets, below the credit minimum | A top-up path to the core storefront with the project context carried over |
| Variations | Scope changes mid-project | A variation request flow priced by the sales team, paid by cash or a second application |
| Documents | Customers need records | Tax invoices, warranty documents and certificates in the account |
| Whose problem is it | Customers confuse Nedbank and us | A help page and in-app routing that says who handles loan questions and who handles goods |
| Decline recovery | A decline ends most sales | The adjust-and-reapply and cash invoice paths already exist; add a callback request to the sales team |

**WhatsApp as a core channel.** Since almost all leads come from social media, WhatsApp should carry order updates, sales hand-off from the assistant, click-to-chat from shared cards, and lead attribution back to the post or ad that started it. It needs explicit opt-in and approved message templates, and sits beside Resend email and in-app notifications.

## Money and risk gaps

Because money lands in the Besbpo account before goods move, the risks that follow funding are the ones most likely to hurt trust. None is covered in the blueprint yet.

| Risk | Scenario | Control to design |
| --- | --- | --- |
| Cancellation after funding | Customer changes their mind, or an item cannot be supplied | A cancellation policy agreed with Nedbank and checked against consumer and electronic-transaction law; a workflow from requested, to reviewed, to unwound, with funds returned through the lender route; made-to-order items handled separately |
| Stock-out after approval | Supplier cannot deliver an approved item | Stock confirmed with suppliers before the application is sent; same-class substitution rules; customer approval of changes; surplus funds handled by rule |
| Price movement | Steel or cement price changes between quote and order | A price-lock window you set; quote expiry dates shown; fixed quote hash; re-quote path if the window passes |
| Final cost differs from approved amount | Delivery distance, offloading or extra labour change the total | Delivery priced before applying; variation orders after; shortfall paid by cash or a second application; surplus rules |
| Reconciliation | Nedbank payments must match orders | Per-order ledger, matching of settlements to orders, unmatched queue, daily reports |
| Custody and supplier payments | Besbpo holds customer-funded money | Payment release only on supplier confirmation or proof of delivery, maker-checker approval on payments, and legal confirmation of the account structure |
| One lender | Nedbank API down or declines widely | Queue and retry with clear customer messages; the lender interface already allows a second lender later |
| Margin stack | Uplift, surcharge, fees, affiliate cash, SVR and ad discounts all draw on the same margin | A margin simulator in admin per class and per project, with floors so combined rewards never exceed margin |
| Fraud | Fake identities, fake influencers, affiliate abuse, address changes after approval | Identity and device checks, payout holds, address lock after approval, manual review queues |
| Services liability | Besbpo acts as main contractor for contractors it does not employ | Standard contract set, insurance requirements for contractors, milestone payments, retention, defects period, written variation orders |
| Price transparency | CSMS prices are above storefront prices | Show the total price including all fees on every screen and a link to cash prices on the core storefront, so no charge appears late |

The first three need decisions with Nedbank and your lawyer before launch because they shape screens and contracts, not just back-office tools.

## Operations and back-office gaps

The blueprint names an admin panel, CRM, invoicing and a project portal. Running 12 000 products across many suppliers needs these modules as well.

| Area | What is missing | Needed at launch? |
| --- | --- | --- |
| Sales console | Lead inbox across web, WhatsApp and social; assisted PAC building for a customer; quote builder; notes, follow-ups, bot hand-off | Yes |
| Catalogue and pricing admin | Imports with approval, uplift rules by class, supplier or period, scheduled price changes, template editor, image manager | Yes |
| Supplier orders | One PAC split into purchase orders per supplier, order acceptance, expected dates, proof of delivery | Yes, basic |
| Supplier portal | Suppliers update stock and prices, confirm orders, upload delivery proof and invoices | Later; start with email and WhatsApp confirmations |
| Logistics | Delivery partner assignment, cost by distance and vehicle, offloading, schedule, failed deliveries | Yes, basic |
| Finance | Order ledger, Nedbank settlement matching, supplier payments, VAT, automatic invoices and credit notes, accounting export | Yes |
| Support | Tickets, response targets, knowledge base, formal complaint escalation | Yes, basic |
| Analytics | Funnel from visit to PAC, application, approval, funding and delivery; approval rates by source; template and image performance; search with no results; margin per project | Yes, funnel and approvals |
| Notifications | Template manager for email, WhatsApp and in-app messages with preview and versions | Yes |
| Moderation | Review queue for comments, influencer posts, supplier pages and ads; takedown and abuse reports | With the social wave |
| Ad manager | Slot booking, creative approval, billing, reports | With the growth wave |
| Affiliate admin | Onboarding, bank verification, rule enforcement, fraud queue, monthly payout run, tax records | With the growth wave |
| Roles and audit | Role matrix, maker-checker for money actions, full audit log, feature flags and rule versions | Yes |

The common thread is that every money action has two people or one automated rule plus one reviewer, and every price, fee and template change is versioned so a past order can always be explained.

## Compliance gates and platform gaps

These are for planning, not legal advice; a South African attorney and, for building rules, a registered professional should confirm each.

**Gates on services and projects.** A gate is a document the system requires before the next step, such as starting work or releasing the next payment to a contractor.

| Gate | Applies to | Blocks until it exists |
| --- | --- | --- |
| Municipal plan approval | New structures such as garages and dwellings | Start of construction and release of labour funds |
| Engineer's certification | Roof structures, slabs and foundations where required | Roof and slab work |
| Home builder registration and enrolment | New homes, including a habitable second dwelling | Start of construction |
| Electrical certificate of compliance | Any electrical installation work | Handover and final payment |
| Plumbing and gas certificates | Where the municipality or the work requires them | Handover |
| Grid-tied solar registration | Solar connected to the grid, where the municipality requires it | Commissioning |
| Contractor and installer registration | Electricians, builders, installers | Assignment of the job |

**Gates on the business itself**

- Credit and consumer rules covering fees, cancellation and disclosures, checked with counsel as already flagged.
- POPIA: a registered information officer, operator agreements with suppliers and delivery partners, a breach response plan, and tools to answer access and deletion requests.
- Advertising rules for influencer and affiliate content, with a mandatory disclosure label.
- Tax records for affiliate payouts and VAT-compliant invoices, confirmed with your accountant.

**Platform gaps**

| Gap | Fix |
| --- | --- |
| Load shedding and weak connections | Installable web app, offline-tolerant PAC with autosave, light pages, a low-data mode, and queued actions that send when the connection returns |
| Social sharing previews | Every card and project link carries a share preview generated from text, since images are optional, plus UTM tracking so a sale traces to the post that started it |
| Search that understands local terms | Synonyms and misspellings (chromadek, stock bricks, brandering), type-ahead, and a log of searches with no results |
| Performance on mid-range phones | Page weight and speed budgets checked in the pipeline on a mid-range Android profile |
| Accessibility | WCAG 2.2 AA, tested with keyboard and screen readers, including the TV and foldable layouts |
| Observability | Error tracking, uptime checks, alerts, and runbooks for the Nedbank connection, payments and notifications |
| Backup and recovery | Scheduled D1 exports, R2 versioning, restore drills, and recovery targets you approve |
| Environments and rollout | Development, staging and production with seed data, feature flags and staged releases |
| Testing | Unit tests on every engine, contract tests against the Nedbank mock, end-to-end journeys, load tests on the feed, visual regression tests |
| Content management | A simple editor for banners, sales posts, policy text and the turnkey presentation slides |
| Consent for analytics | Cookie consent that gates Clarity and analytics under POPIA |

## Roadmap placement and decisions needed

One structural change: add a **content track** that runs beside the code waves from the start. Templates, catalogue data and images are work with owners and deadlines, not code, and without them the engines have nothing complete to calculate.

| Gap | Where it lands | Notes |
| --- | --- | --- |
| Product data model, relationships, lifecycle | Wave 1 | Schema first so every later wave builds on it |
| Template engine, tiers, completeness meter | Wave 2 | Generalises the prototype's primary and dependant rules |
| Image-optional card looks, share previews | Wave 2 | Card renders text, class or photo versions from day one |
| Saved projects, share link, autosave | Waves 2 and 3 | Autosave also covers load shedding |
| Calculators, price lock, quote expiry | Wave 3 | Price rules versioned from the start |
| Pre-application checklist, document handling | Wave 4 | Depends on the Nedbank process |
| Cancellation and unwind, stock confirmation, substitution | Design in Wave 3, build in Waves 4 and 5 | Needs Nedbank and legal input first |
| Sales console, supplier orders, finance ledger, support, WhatsApp, notification templates | Wave 5 | Launch-critical operations |
| Image manager and coverage dashboard | Wave 5 | Admin side of the image model |
| Compliance gates | Fields in templates from Wave 2; enforcement in Waves 9 and 10 | Applies once services go live |
| Supplier portal, ad manager, affiliate admin, moderation | With their parent waves | Social, growth and services waves |
| **Content track** | Starts now | Garage, roof and paving templates first; Tier A product data; headline images |

**Decisions recorded**

| Decision | Outcome |
| --- | --- |
| Who validates templates | Quantity surveyor and builder both validate, the QS has highest precedence. Until they are hired, management validates and acts as the third party. |
| Garage assumptions | Approved. Two door options: two single doors, or one large door for a double garage. |
| Storage and security | Sold as Good, Better, Best packs. |
| Cancellation and unwind rules | Approved. |
| Price-lock window | 30 days. |
| Applicant documents | Nedbank handles sensitive KYC/FICA documents and credit applications. CSMS never stores them. |
| Order of templates after garage, roof and paving | Left to Claude: boundary wall and gate, bathroom, kitchen, solar and backup power, then home extension. Chosen by repeat purchase and by how common the project is in KwaZulu-Natal. |
| Image supply | Sales team manages images; suppliers may provide them for staff approval. |
| Shared class images | Left to Claude: only classes where products look alike (aggregates, cement, bricks and blocks, sand, pipe fittings, timber lengths). Never for branded, electrical, tools or finish items. |
| WhatsApp Business | Recommendations approved. |
| Launch languages | English, isiZulu and Afrikaans. |

The garage is now being built as a full template in the prototype, so you can see the completeness meter, tiers and the R400 000 limit working together.

In terms of who validates - I'll go with both with a quantity surveyor being the party with the highest precedence: however, since we will launch without the two yet, the management will do and once we hire these parties will be responsible, therefore, management has to be the 3rd party&#32;

The garage assumptions are good, we can have two sections or options as some modern garages use a single large door suitable for a double garage and yes Good,  Better and Best Picks are the best way to sell storage and security.

I approve cancellation and unwind rules, in terms of price lock duration, I think 30 days is better.&#32;

This is a difficult one in terms of who collects applicant documents, I've done some research here; Nedbank should handle the sensitive KYC/FICA documents and credit applications

In terms of the order of templates I'll leave that with you to decide

The sales team will manage the supply of images, suppliers can provide images and we'll manage them. In terms of which classes may use a shared class image I'll leave this with you.&#32;

I approve your WhatsApp business integration recommendations.

In terms of launch languages beyond English I approve both the languages you have suggested.

## Money out: suppliers, failed deliveries and creator payouts

Decided 11 December 2026. Rules marked (Claude) were delegated to Claude and are open to change.

| Topic | Rule |
| --- | --- |
| Supplier payment | Aggregated Aggregates pays suppliers by EFT within 24 hours of receiving funds. Supplier confirms stock and price in writing first. One staff member prepares the EFT batch and a second approves it. A change of supplier bank details needs a verified callback and a waiting period. (Claude) |
| Supplier agreement | Every supplier signs a standard written agreement before going live. It covers no-show, wrong or damaged goods, late delivery, redelivery cost, and penalty or withheld payment. |
| Failed delivery | Aggregated Aggregates owns it and fixes it, including changing supplier. The customer is never penalised. The supplier agreement lets us recover the cost from the supplier. |
| Reward mode | One reward per order. The person's own mode decides: voucher mode (SVR, 0.8%, R1 = SVR8) or cash affiliate mode (RAS). The mode is fixed when the link is clicked. (Claude) |
| Commission base | Materials and services only. The surcharge, fees and interest are excluded. |
| Earning statuses | Pending (order funded), Confirmed (delivered and cancellation window passed), Paid. A cancelled or unwound order reverses the earning. A later loan default does not. |
| Cash rate tiers | 0.5% by default, 0.8% above R100 000 confirmed in a month, 1.2% above R500 000. (Claude) |
| Payout | Monthly EFT to a verified bank account. The statement is published by the third working day. Payment is made on or before the 21st working day. Minimum R500, with lower balances rolling over. First payout held 30 days for review. (Claude) |
| Statement | Facebook-style: opening balance, confirmed earnings by order, reversals, net payable, payment date and bank reference. |
| Fraud controls | Buying through your own link earns nothing. Bank account name must match the account holder. Attribution window 30 days, last click. Affiliate accounts can be suspended and earnings held. (Claude) |
| Voucher expiry | Set at the legal minimum for vouchers once counsel confirms it. (Claude) |

**To check with a lawyer or accountant before launch:** whether paying cash for credit referrals is regulated, and Nedbank's own rules on it; minimum voucher validity; tax records and when to collect tax numbers; affiliate disclosure wording.
