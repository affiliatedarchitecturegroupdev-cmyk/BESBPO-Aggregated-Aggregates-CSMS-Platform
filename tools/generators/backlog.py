import json,csv
# (id, phase, epic, title, deps, est_files, est_loc, agent, human_gate, acceptance)
T=[
# Phase 0: foundation
('FND-001','P0','Foundation','Init pnpm monorepo from scaffold, CI, biome, branch rules',[],12,250,'infra','merge','CI runs typecheck and tests on every PR'),
('FND-002','P0','Foundation','Cloudflare project: Workers, D1, R2, KV, Pages, environments dev/staging/prod',['FND-001'],8,180,'infra','review','staging URL serves /health; secrets set via wrangler only'),
('FND-003','P0','Foundation','Apply D1 migration 0001 and seed; add migration runner script',['FND-002'],4,120,'backend','merge','migrate + seed on empty DB gives 115 products'),
('FND-004','P0','Foundation','Shared types and request/response schemas generated from openapi.yaml',['FND-001'],10,600,'backend','merge','schemas validate every example in openapi.yaml'),
('FND-005','P0','Foundation','Design tokens package, Tailwind preset, base layout, fonts',['FND-001'],8,260,'frontend','review','tokens match design/tokens; contrast checks pass'),
('FND-006','P0','Foundation','Structured logging, request IDs, error envelope, no personal data in logs',['FND-001'],6,220,'backend','merge','error pages show reference code, never stack traces'),
('FND-007','P0','Foundation','Playwright e2e harness and visual snapshots from prototype screens',['FND-005'],10,420,'qa','merge','snapshots stored for 11 reference screens'),
('FND-008','P0','Foundation','Feature flags and settings table (surcharge mode, labour mode, uplift, demo rate)',['FND-003'],6,260,'backend','merge','flags editable only by management'),
# Phase 1 core
('CAT-001','P1','Catalogue','Product and class API (list, detail, relations, departments)',['FND-003'],8,480,'backend','merge','matches prototype counts; p95 < 200 ms'),
('CAT-002','P1','Catalogue','Search (CF-native or Typesense) with department filter and typo tolerance',['CAT-001'],8,420,'backend','review','finds "cement" "ibr" "tiles" queries from prototype'),
('CAT-003','P1','Catalogue','Product class imagery policy, shared class images, supplier image upload to R2',['CAT-001'],9,450,'backend','review','cards without images stay text-only; no placeholders'),
('CAT-004','P1','Catalogue','Datasheet and spec storage (R2) and Specs and details data model',['CAT-001'],6,300,'backend','merge','every spec row editable in console'),
('CAT-005','P1','Catalogue','Merchandising rules engine (best sellers, new arrivals, budget rails, recently viewed)',['CAT-001','FND-008'],10,520,'backend','review','rails driven by data, not hard-coded'),
('WEB-001','P1','Storefront','Feed shell: header, search, tabs, masonry feed, bottom nav, cart strip',['FND-005','CAT-001'],16,900,'frontend','review','matches sf-01, sf-09 screenshots at 390 and 1280 px'),
('WEB-002','P1','Storefront','Product card with monthly estimate, Specs and details link, share',['WEB-001'],8,420,'frontend','review','card matches sf-02; link opens sheet'),
('WEB-003','P1','Storefront','Specs and details sheet: spec table, datasheet, goes-well-with, add to cart, deep link #p=',['WEB-002','CAT-004'],10,560,'frontend','review','matches sf-03; deep link opens sheet'),
('WEB-004','P1','Storefront','Merchandising rails (project, monthly budget, best sellers, new, recent, other ways to shop)',['WEB-001','CAT-005'],10,520,'frontend','review','matches sf-02'),
('WEB-005','P1','Storefront','Ecosystem footer (5 platforms), social icon row from settings, legal links',['WEB-001'],6,260,'frontend','review','links per docs/specs/ecosystem-links.md'),
('WEB-006','P1','Storefront','Chat bubble and assistant panel, human hand-off',['WEB-001'],8,420,'frontend','review','bubble sits above cart strip on phones'),
('WEB-007','P1','Storefront','Coverage checker (towns, delivery partner, window)',['WEB-001'],5,260,'frontend','merge','193 towns loaded from data'),
('WEB-008','P1','Storefront','Languages English, isiZulu, Afrikaans with string catalogue',['WEB-001'],12,700,'frontend','human translator','all UI strings externalised; zu and af reviewed by native speakers'),
('WEB-009','P1','Storefront','Accessibility pass: WCAG 2.2 AA, focus order, 44 px targets, reduced motion',['WEB-004'],0,350,'qa','review','axe has zero serious issues on 11 reference screens'),
('PAC-001','P1','Cart','PAC (project allocation cart) state, lines, edit, drag-to-add, reorder',['WEB-001'],10,640,'frontend','review','matches sf-05'),
('PAC-002','P1','Cart','Quote pricing endpoint using fee engine; labour mode inside loan or paid separately',['PAC-001','CAT-001'],6,380,'backend','merge','response equals golden vectors'),
('PAC-003','P1','Cart','Completeness engine tiers Essential/Recommended/Optional with QS-validated templates',['PAC-002'],12,900,'backend','review','7 templates reproduce prototype quantities'),
('PAC-004','P1','Cart','30-day price lock and expiry job',['PAC-002'],6,300,'backend','merge','canMove tests; expiry after 30 days'),
('PAC-005','P1','Cart','Credit wishlist check and cash invoice export (PDF)',['PAC-002'],8,500,'backend','review','invoice PDF matches console invoice import'),
('TPL-001','P1','Templates','Template builder and validation workflow (QS precedence, management interim)',['PAC-003'],12,800,'fullstack','QS sign-off','validated_role recorded; draft templates hidden'),
('TPL-002','P1','Templates','Turnkey, quote builder, project portals, small works, maintenance plans',['PAC-003'],24,1800,'fullstack','review','Wave 3 prototype behaviours reproduced'),
('AUTH-001','P1','Accounts','Supabase Auth: register, login, reset, email and phone verification',['FND-002'],12,640,'backend','security review','no passwords stored by us; verified email required to apply'),
('AUTH-002','P1','Accounts','Staff auth: separate hostname, company sign-in, TOTP 2FA, Cloudflare Access',['AUTH-001'],8,420,'backend','security review','staff cannot sign in without 2FA'),
('AUTH-003','P1','Accounts','Roles and permissions middleware from domain package',['AUTH-002'],6,240,'backend','security review','403 test for every action x role'),
('ACC-001','P1','Accounts','Account area: profile, addresses, orders, wishlist, sessions, consents',['AUTH-001'],18,1100,'fullstack','review','POPIA export and delete requests work'),
('CHK-001','P1','Checkout','Checkout steps: review, delivery, consent, decision (4-step)',['PAC-002','ACC-001'],12,900,'fullstack','review','matches sf-06'),
('CHK-002','P1','Checkout','Nedbank offers screen: all terms 6 to 72 months, itemised charges, optional insurance',['CHK-001','LND-002'],8,560,'frontend','review','matches sf-07; 7 terms always visible'),
('CHK-003','P1','Checkout','Accept screen: funds-to-Aggregated-Aggregates statement, cancellation policy consent',['CHK-002'],6,320,'frontend','legal review','consent text approved by lawyer'),
('CHK-004','P1','Checkout','Decision screens: approved, pending, declined, error with reference code',['CHK-003'],8,420,'frontend','review','all states reachable via mock scenarios'),
('LND-001','P1','Lender','LenderPort interface, errors, idempotency, amount guard (in scaffold)',['FND-001'],6,380,'backend','merge','tests in packages/lender-port pass'),
('LND-002','P1','Lender','Mock lender with all scenarios and API wiring',['LND-001','PAC-002'],6,420,'backend','merge','e2e: approve, decline, no record, blocked, timeout-after-accept'),
('LND-003','P1','Lender','Nedbank adapter against sandbox (token, intent, status, offers, detail, accept)',['LND-002'],8,900,'backend','Nedbank sandbox access','contract tests pass in sandbox; secrets server-side only'),
('LND-004','P1','Lender','Portal-link route adapter (hosted Nedbank application)',['LND-002'],4,320,'backend','Nedbank confirmation','second adapter behind same interface'),
('LND-005','P1','Lender','Polling scheduler and hourly reconciliation job',['LND-002'],6,520,'backend','review','no order stuck after simulated missed update'),
('ORD-001','P1','Orders','Order creation, order_ref, state machine API with audit log',['PAC-004','LND-002'],8,520,'backend','merge','illegal transitions return 409'),
('ORD-002','P1','Orders','Order tracking roadmap and notifications timeline',['ORD-001'],8,460,'fullstack','review','roadmap matches prototype steps'),
('ORD-003','P1','Orders','Cancellation and unwind: calculator, penalty, supplier handling, repay lender',['ORD-001'],10,700,'backend','legal review','policy text approved; numbers from settings'),
('ORD-004','P1','Orders','Delivery: partner selection, Pargo eligibility, failed-delivery remedy workflow',['ORD-001'],10,640,'fullstack','review','failed delivery never asks customer to chase'),
('SUP-001','P1','Suppliers','Supplier onboarding, agreement e-sign, bank verification (Schedule C)',['AUTH-003'],14,900,'fullstack','legal review','no go-live without signed agreement'),
('SUP-002','P1','Suppliers','Supplier orders (email, portal, WhatsApp), confirmation within 4 business hours',['ORD-001','SUP-001'],10,700,'fullstack','review','SLA clocks visible in console'),
('SUP-003','P1','Suppliers','Supplier payments: prepare, approve (two-person), EFT file, 24-hour due clock',['SUP-002'],10,720,'backend','finance review','same person cannot prepare and approve'),
('SUP-004','P1','Suppliers','Official supplier pages with moderated content',['SUP-001'],6,340,'frontend','review','content moderation queue in console'),
('CON-001','P1','Console','Console shell, role landing, navigation, drawers, audit trail',['AUTH-003'],16,1100,'frontend','review','matches console-01..09'),
('CON-002','P1','Console','Applications queue, nudges, notes, cash invoices',['CON-001','ORD-001'],10,700,'fullstack','review','prototype Applications behaviour reproduced'),
('CON-003','P1','Console','Funds-received recording by sales managers and management, match to lender payment',['CON-002','LND-005'],6,420,'fullstack','finance review','agents and finance cannot record'),
('CON-004','P1','Console','Invoice import from core storefront PDF; line confirmation',['CON-002'],10,640,'fullstack','review','Wave 1 behaviour reproduced'),
('CON-005','P1','Console','Templates and catalogue management, headline ranking, price alerts',['TPL-001'],12,860,'fullstack','review','Stats SA index feed optional'),
('CON-006','P1','Console','Reports, exports, audit log browser',['CON-001'],10,620,'fullstack','review','CSV export respects roles'),
('CON-007','P1','Console','Settings: surcharge mode, labour rate, fees, social links, ecosystem links, merchandising',['FND-008','CON-001'],8,420,'fullstack','management only','changes audited'),
('CRT-001','P1','Creators','Creator profiles, links, one reward per order, three statuses, rate tiers',['ORD-001'],12,820,'fullstack','review','commission only on materials and services'),
('CRT-002','P1','Creators','Statements and EFT payouts (monthly within 21 working days), fraud controls',['CRT-001'],10,640,'backend','finance review','self-purchase through own link blocked'),
('NTF-001','P1','Notifications','Transactional emails (Resend) from the 16 template list',['AUTH-001'],18,900,'backend','review','all 16 templates render in 3 languages'),
('NTF-002','P1','Notifications','WhatsApp Business messages and in-app notification centre',['NTF-001'],8,520,'backend','Meta template approval','templates approved by Meta'),
('LEG-001','P1','Legal','Legal and policy pages (15 items) as CMS content with versioning',['WEB-001'],16,500,'frontend','lawyer','all 15 reviewed by South African counsel'),
('LEG-002','P1','Legal','Cookie consent, preferences, marketing opt-in and unsubscribe',['LEG-001'],8,380,'frontend','review','no non-essential cookie before consent'),
('LEG-003','P1','Legal','POPIA data map implemented: retention jobs, export, delete, breach register',['ACC-001'],10,600,'backend','legal review','per docs/quality/popia-data-map.md'),
('ERR-001','P1','System','Error and status pages (14 types), maintenance page, reference codes',['FND-006'],12,420,'frontend','review','no stack traces; next step and support route on each'),
('SUP-005','P1','Support','Contact, FAQ, help centre, ticket submit and tracking, complaints',['ACC-001'],16,1000,'fullstack','review','ticket states tracked end to end'),
('SEC-001','P1','Security','Threat-model controls: rate limits, CSRF, headers, secrets scanning, dependency audit',['FND-002'],8,420,'security','security review','all STRIDE items in docs/quality/threat-model.md closed or accepted'),
('SEC-002','P1','Security','Penetration test and fixes before public launch',['SEC-001'],0,200,'security','external tester','no high findings open'),
('QA-001','P1','Quality','Unit and contract test suites: fee engine, state machines, API',['FND-007'],24,2200,'qa','merge','coverage gate on packages/*'),
('QA-002','P1','Quality','E2E journeys: build cart, credit approve, decline, cancel, supplier pay',['QA-001'],12,1100,'qa','merge','run on every staging deploy'),
('QA-003','P1','Quality','Load test: 5 000 concurrent feed users, 200 checkouts per hour',['QA-002'],4,300,'qa','review','p95 budgets in docs/quality/test-strategy.md'),
('OPS-001','P1','Operations','Runbooks: lender outage, missed funds, supplier failure, data request',['CON-003'],0,0,'docs','review','4 runbooks in docs/'),
# Phase 2
('GRW-001','P2','Growth','Product reviews and ratings with moderation',['ACC-001'],10,700,'fullstack','review','only verified purchasers can review'),
('GRW-002','P2','Growth','Compare products, advanced search, brand directory',['CAT-002'],12,800,'frontend','review',''),
('GRW-003','P2','Growth','Loyalty and vouchers expansion, referral tuning',['CRT-001'],8,520,'fullstack','review',''),
('GRW-004','P2','Growth','Returns self-service: request, tracking, refund status, exchange',['ORD-003'],14,900,'fullstack','legal review',''),
('GRW-005','P2','Growth','Ads and sponsored cards with moderation',['CON-006'],8,520,'fullstack','review',''),
('GRW-006','P2','Growth','Guest order lookup, abandoned-cart reminders (lawful)',['ORD-002'],6,360,'fullstack','legal review',''),
('GRW-007','P2','Growth','Real project case studies with consent flag',['TPL-002'],6,360,'fullstack','owner consent',''),
('GRW-008','P2','Growth','Direct Desk integration (documents pending)',['WEB-005'],8,520,'fullstack','documents from owner','blocked until Direct Desk documents supplied'),
('GRW-009','P2','Growth','Cash on Delivery and Escrow cross-links and referral handoff',['WEB-005'],6,360,'fullstack','documents from owner','blocked until platform documents supplied'),
# Phase 3
('ENT-001','P3','Enterprise','Open supplier marketplace: seller dashboard, performance, payouts',['SUP-003'],30,2400,'fullstack','review',''),
('ENT-002','P3','Enterprise','Second lender behind LenderPort; lender comparison',['LND-003'],8,800,'backend','review',''),
('ENT-003','P3','Enterprise','Wholesale and corporate procurement flows',['ENT-001'],16,1200,'fullstack','review',''),
('ENT-004','P3','Enterprise','Advanced analytics and forecasting',['CON-006'],14,1100,'fullstack','review',''),
('ENT-005','P3','Enterprise','Native shell apps (PWA first, store apps if needed)',['WEB-009'],10,900,'frontend','review',''),
]
ids={t[0] for t in T}
for t in T:
    for d in t[4]: assert d in ids,(t[0],d)
rows=[dict(id=t[0],phase=t[1],epic=t[2],title=t[3],depends_on=';'.join(t[4]),est_files=t[5],est_loc=t[6],agent_type=t[7],human_gate=t[8],acceptance=t[9]) for t in T]
M='/home/claude/master/'
w=csv.DictWriter(open(M+'docs/specs/backlog-tasks.csv','w',newline=''),fieldnames=list(rows[0].keys()));w.writeheader();w.writerows(rows)
json.dump(rows,open(M+'data/backlog-tasks.json','w'),indent=1)
tot={}
for r in rows:
    p=r['phase'];tot.setdefault(p,[0,0,0]);tot[p][0]+=1;tot[p][1]+=r['est_files'];tot[p][2]+=r['est_loc']
print(tot, 'ALL',sum(v[0] for v in tot.values()),sum(v[1] for v in tot.values()),sum(v[2] for v in tot.values()))
ep={}
for r in rows: ep.setdefault((r['phase'],r['epic']),[0,0,0]);e=ep[(r['phase'],r['epic'])];e[0]+=1;e[1]+=r['est_files'];e[2]+=r['est_loc']
json.dump([dict(phase=k[0],epic=k[1],tasks=v[0],files=v[1],loc=v[2]) for k,v in ep.items()],open('/tmp/epics.json','w'))
