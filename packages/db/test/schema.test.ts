import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

function fresh(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  db.exec(read("../migrations/0001_init.sql"));
  db.exec(read("../migrations/0002_specs_coverage_delivery.sql"));
  db.exec(read("../migrations/0003_jobs.sql"));
  db.exec(read("../migrations/0004_merchandising.sql"));
  db.exec(read("../migrations/0005_wishlist_cash_invoice.sql"));
  db.exec(read("../migrations/0006_services_projects.sql"));
  db.exec(read("../migrations/0007_invoice_imports.sql"));
  db.exec(read("../migrations/0008_creators.sql"));
  db.exec(read("../migrations/0009_portal_links.sql"));
  db.exec(read("../migrations/0010_supplier_pages.sql"));
  db.exec(read("../migrations/0011_email_verification.sql"));
  db.exec(read("../migrations/0012_creator_payouts.sql"));
  db.exec(read("../migrations/0013_email_outbox.sql"));
  db.exec(read("../migrations/0014_notifications.sql"));
  db.exec(read("../migrations/0015_consent.sql"));
  db.exec(read("../migrations/0016_account.sql"));
  db.exec(read("../migrations/0017_delivery_issues.sql"));
  db.exec(read("../migrations/0018_order_unwinds.sql"));
  db.exec(read("../migrations/0019_supplier_onboarding.sql"));
  db.exec(read("../migrations/0020_supplier_order_sla.sql"));
  db.exec(read("../migrations/0021_privacy_retention.sql"));
  db.exec(read("../migrations/0022_product_reviews.sql"));
  db.exec(read("../migrations/0023_order_returns.sql"));
  db.exec(read("../migrations/0024_product_brands.sql"));
  db.exec(read("../migrations/0025_sponsored_cards.sql"));
  db.exec(read("../migrations/0026_guest_lookup_cart_reminders.sql"));
  db.exec(read("../migrations/0027_loyalty_vouchers.sql"));
  db.exec(read("../migrations/0028_session_revocation.sql"));
  db.exec(read("../migrations/0029_case_studies.sql"));
  db.exec(read("../migrations/0030_catalogue_rankings_alerts.sql"));
  db.exec(read("../migrations/0031_legal_documents.sql"));
  db.exec(read("../migrations/0032_support_tickets.sql"));
  db.exec(read("../seed.sql"));
  db.exec(read("../seed_reference.sql"));
  db.exec(read("../seed_legal.sql"));
  return db;
}

const count = (db: DatabaseSync, sql: string): number => Number((db.prepare(sql).get() as { n: number }).n);

test("migrations and seed produce the full sample catalogue", () => {
  const db = fresh();
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM products"), 115);
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM product_classes"), 65);
  assert.ok(count(db, "SELECT COUNT(*) AS n FROM product_specs") > 10);
  assert.ok(count(db, "SELECT COUNT(*) AS n FROM product_relations") > 10);
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM coverage_towns"), 9);
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM templates"), 7);
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM suppliers"), 3);
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM settings"), 4);
  db.close();
});

test("merchandising rails are data rows and every product has an arrival date", () => {
  const db = fresh();
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM merchandising_rails"), 5);
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM merchandising_rails WHERE active=1"), 5);
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM products WHERE created_at IS NULL"), 0);
  db.close();
});

test("money is stored as integer cents and products keep their department", () => {
  const db = fresh();
  const row = db.prepare("SELECT base_price_cents, department FROM products WHERE id='tile'").get() as {
    base_price_cents: number;
    department: string;
  };
  assert.equal(row.base_price_cents, 18900);
  assert.equal(row.department, "decor");
  db.close();
});

test("a product cannot reference a missing class", () => {
  const db = fresh();
  assert.throws(() =>
    db.prepare("INSERT INTO products(id,class_id,name,unit,base_price_cents,department) VALUES('x','nope','X','each',100,'bm')").run(),
  );
  db.close();
});

function minimalOrder(db: DatabaseSync): void {
  db.exec(`
    INSERT INTO users(id,auth_id,email,created_at) VALUES('u1','u1','u1@example.com','2026-12-17T00:00:00Z');
    INSERT INTO users(id,auth_id,email,created_at) VALUES('u2','u2','u2@example.com','2026-12-17T00:00:00Z');
    INSERT INTO quotes(id,user_id,materials_cents,labour_cents,surcharge_cents,consultation_fee_cents,orchestration_fee_cents,total_cents,fee_config_json,created_at)
      VALUES('q1','u1',1000,0,80,59900,0,60980,'{}','2026-12-17T00:00:00Z');
    INSERT INTO orders(id,order_ref,quote_id,user_id,state,total_cents,created_at,updated_at)
      VALUES('o1','AA-20261217-AAAAA','q1','u1','credit_approved',60980,'2026-12-17T00:00:00Z','2026-12-17T00:00:00Z');
    INSERT INTO suppliers(id,legal_name) VALUES('s1','Supplier');
    INSERT INTO supplier_orders(id,order_id,supplier_id,amount_cents) VALUES('so1','o1','s1',50000);
  `);
}

test("two-person rule is enforced by the database, not only the API", () => {
  const db = fresh();
  minimalOrder(db);
  db.prepare(
    "INSERT INTO supplier_payments(id,supplier_order_id,amount_cents,prepared_by,due_by) VALUES('p1','so1',50000,'u1','2026-12-18T00:00:00Z')",
  ).run();
  assert.throws(() => db.prepare("UPDATE supplier_payments SET approved_by='u1' WHERE id='p1'").run());
  db.prepare("UPDATE supplier_payments SET approved_by='u2' WHERE id='p1'").run();
  const row = db.prepare("SELECT approved_by FROM supplier_payments WHERE id='p1'").get() as { approved_by: string };
  assert.equal(row.approved_by, "u2");
  db.close();
});

test("loan terms outside 6 to 72 months are rejected", () => {
  const db = fresh();
  minimalOrder(db);
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO loans(id,order_id,amount_cents,term_months,created_at,updated_at) VALUES('l1','o1',60980,5,'2026-12-17T00:00:00Z','2026-12-17T00:00:00Z')",
      )
      .run(),
  );
  db.prepare(
    "INSERT INTO loans(id,order_id,amount_cents,term_months,created_at,updated_at) VALUES('l2','o1',60980,72,'2026-12-17T00:00:00Z','2026-12-17T00:00:00Z')",
  ).run();
  assert.equal(count(db, "SELECT COUNT(*) AS n FROM loans WHERE term_months=72"), 1);
  db.close();
});

test("creator payouts enforce two people and one payout per earning", () => {
  const db = fresh();
  minimalOrder(db);
  db.exec(`
    INSERT INTO creators(id,user_id,mode,handle,display_name,status,created_at) VALUES('c1','u1','cash','creator-one','Creator One','active','2026-12-17T00:00:00Z');
    INSERT INTO earnings(id,creator_id,order_id,basis_cents,rate_bp,amount_cents,status,created_at,confirmed_at)
      VALUES('e1','c1','o1',100000,50,500,'confirmed','2026-12-17T00:00:00Z','2026-11-15T00:00:00Z');
    INSERT INTO creator_payouts(id,creator_id,period_start,period_end,amount_cents,status,prepared_by,prepared_at)
      VALUES('p1','c1','2026-11-01','2026-11-30',500,'prepared','u1','2026-12-17T00:00:00Z');
    INSERT INTO creator_payout_items(payout_id,earning_id,amount_cents) VALUES('p1','e1',500);
  `);
  assert.throws(() => db.prepare("UPDATE creator_payouts SET approved_by='u1' WHERE id='p1'").run());
  db.prepare("UPDATE creator_payouts SET approved_by='u2' WHERE id='p1'").run();
  assert.throws(() => db.prepare("UPDATE creator_payouts SET paid_by='u2' WHERE id='p1'").run());
  assert.throws(() => db.prepare("INSERT INTO creator_payout_items(payout_id,earning_id,amount_cents) VALUES('p1','e1',500)").run());
  db.close();
});

test("job migration adds polling backoff state and the quote expiry index", () => {
  const db = fresh();
  const loanColumns = db.prepare("PRAGMA table_info(loans)").all() as { name: string }[];
  assert.ok(loanColumns.some((column) => column.name === "poll_attempts"));
  const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index'").all() as { name: string }[];
  assert.ok(indexes.some((index) => index.name === "idx_quotes_expiry"));
  db.close();
});

test("email outbox stores rendered messages and valid statuses", () => {
  const db = fresh();
  db.prepare(
    "INSERT INTO email_outbox(id,to_email,template,locale,subject,html,text,status,created_at) VALUES('em1','a@example.com','welcome','af','Welkom','<p>Welkom</p>','Welkom','queued','2026-12-17T00:00:00Z')",
  ).run();
  const row = db.prepare("SELECT status, locale FROM email_outbox WHERE id='em1'").get() as { status: string; locale: string };
  assert.equal(row.status, "queued");
  assert.equal(row.locale, "af");
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO email_outbox(id,to_email,template,locale,subject,html,text,status,created_at) VALUES('em2','b@example.com','welcome','fr','Hi','<p>Hi</p>','Hi','queued','2026-12-17T00:00:00Z')",
      )
      .run(),
  );
  db.close();
});

test("notifications and WhatsApp outbox enforce statuses", () => {
  const db = fresh();
  db.prepare("INSERT INTO users(id,auth_id,email,created_at) VALUES('cust_1','auth_1','c@example.com','2026-12-17T00:00:00Z')").run();
  db.prepare(
    "INSERT INTO notifications(id,user_id,kind,title,body,created_at) VALUES('n1','cust_1','order','Order confirmed','Order AA-1 is in','2026-12-17T00:00:00Z')",
  ).run();
  const row = db.prepare("SELECT read_at FROM notifications WHERE id='n1'").get() as { read_at: string | null };
  assert.equal(row.read_at, null);
  db.prepare("UPDATE notifications SET read_at='2026-12-17T01:00:00Z' WHERE id='n1'").run();
  assert.equal(
    (db.prepare("SELECT read_at FROM notifications WHERE id='n1'").get() as { read_at: string }).read_at,
    "2026-12-17T01:00:00Z",
  );
  db.prepare(
    "INSERT INTO whatsapp_outbox(id,to_mobile,template,locale,payload_json,created_at) VALUES('w1','+27820000000','order_update','en','{}','2026-12-17T00:00:00Z')",
  ).run();
  assert.equal((db.prepare("SELECT status FROM whatsapp_outbox WHERE id='w1'").get() as { status: string }).status, "queued");
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO whatsapp_outbox(id,to_mobile,template,locale,payload_json,status,created_at) VALUES('w2','+2782','order_update','en','{}','bogus','2026-12-17T00:00:00Z')",
      )
      .run(),
  );
  db.close();
});

test("consent events keep history and reject non-boolean flags", () => {
  const db = fresh();
  db.prepare("INSERT INTO users(id,auth_id,email,created_at) VALUES('cust_1','auth_1','c@example.com','2026-12-17T00:00:00Z')").run();
  db.prepare(
    "INSERT INTO consent_events(id,user_id,analytics,marketing,source,created_at) VALUES('c1','cust_1',1,0,'banner','2026-12-17T00:00:00Z')",
  ).run();
  db.prepare(
    "INSERT INTO consent_events(id,user_id,analytics,marketing,source,created_at) VALUES('c2','cust_1',0,1,'preferences','2026-12-17T01:00:00Z')",
  ).run();
  const rows = db.prepare("SELECT id, marketing FROM consent_events WHERE user_id='cust_1' ORDER BY created_at").all() as {
    id: string;
    marketing: number;
  }[];
  assert.deepEqual(
    rows.map((row) => row.id),
    ["c1", "c2"],
  );
  assert.equal(rows[1]?.marketing, 1);
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO consent_events(id,user_id,analytics,marketing,source,created_at) VALUES('c3','cust_1',2,0,'banner','2026-12-17T02:00:00Z')",
      )
      .run(),
  );
  db.close();
});

test("account requests and sessions are constrained", () => {
  const db = fresh();
  db.prepare("INSERT INTO users(id,auth_id,email,created_at) VALUES('cust_1','auth_1','c@example.com','2026-12-17T00:00:00Z')").run();
  db.prepare(
    "INSERT INTO account_requests(id,user_id,kind,reference,created_at,completed_at) VALUES('r1','cust_1','export','POPIA-EXP-1','2026-12-17T00:00:00Z','2026-12-17T00:00:00Z')",
  ).run();
  db.prepare(
    "INSERT INTO auth_sessions(id,user_id,method,created_at,last_seen_at) VALUES('s1','cust_1','email','2026-12-17T00:00:00Z','2026-12-17T00:00:00Z')",
  ).run();
  assert.equal((db.prepare("SELECT status FROM account_requests WHERE id='r1'").get() as { status: string }).status, "completed");
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO account_requests(id,user_id,kind,reference,created_at) VALUES('r2','cust_1','share','POPIA-X-1','2026-12-17T00:00:00Z')",
      )
      .run(),
  );
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO auth_sessions(id,user_id,method,created_at,last_seen_at) VALUES('s2','cust_1','password','2026-12-17T00:00:00Z','2026-12-17T00:00:00Z')",
      )
      .run(),
  );
  db.prepare("UPDATE users SET deletion_requested_at='2026-12-17T01:00:00Z' WHERE id='cust_1'").run();
  assert.ok(
    (db.prepare("SELECT deletion_requested_at FROM users WHERE id='cust_1'").get() as { deletion_requested_at: string })
      .deletion_requested_at,
  );
  db.close();
});

test("case studies cannot be published without recorded consent", () => {
  const db = fresh();
  const insert = (id: string, slug: string, status: string) =>
    db
      .prepare(
        `INSERT INTO case_studies(id,slug,title,summary,owner_name,status,created_at,updated_at)
         VALUES(?,?,?,?,?,?,'2026-12-21T00:00:00Z','2026-12-21T00:00:00Z')`,
      )
      .run(id, slug, "Kitchen", "A complete kitchen replacement.", "N. Dlamini", status);
  assert.throws(() => insert("cs1", "kitchen", "published"));
  insert("cs1", "kitchen", "draft");
  assert.throws(() => insert("cs2", "kitchen", "draft"));
  db.prepare(
    "UPDATE case_studies SET consent_status='granted', consent_reference='CONSENT-1', consent_granted_at='2026-12-21T01:00:00Z', status='published' WHERE id='cs1'",
  ).run();
  assert.equal((db.prepare("SELECT status FROM case_studies WHERE id='cs1'").get() as { status: string }).status, "published");
  db.close();
});

test("headline ranks and active price alerts are unique", () => {
  const db = fresh();
  db.prepare("INSERT INTO users(id,auth_id,email,created_at) VALUES('cust_1','auth_1','c@example.com','2026-12-21T00:00:00Z')").run();
  db.prepare(
    "INSERT INTO product_headlines(class_id,product_id,rank,source,updated_at) VALUES('c009','cement',1,'manual','2026-12-21T00:00:00Z')",
  ).run();
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO product_headlines(class_id,product_id,rank,source,updated_at) VALUES('c009','g_mcem',1,'manual','2026-12-21T00:00:00Z')",
      )
      .run(),
  );
  db.prepare(
    "INSERT INTO product_headlines(class_id,product_id,rank,source,updated_at) VALUES('c009','g_mcem',2,'manual','2026-12-21T00:00:00Z')",
  ).run();
  db.prepare(
    "INSERT INTO price_alerts(id,user_id,product_id,status,created_at) VALUES('pa1','cust_1','cement','active','2026-12-21T00:00:00Z')",
  ).run();
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO price_alerts(id,user_id,product_id,status,created_at) VALUES('pa2','cust_1','cement','active','2026-12-21T00:00:00Z')",
      )
      .run(),
  );
  db.prepare("UPDATE price_alerts SET status='cancelled' WHERE id='pa1'").run();
  db.prepare(
    "INSERT INTO price_alerts(id,user_id,product_id,status,created_at) VALUES('pa2','cust_1','cement','active','2026-12-21T00:00:00Z')",
  ).run();
  db.close();
});

test("legal documents keep one version number per slug and only draft or published states", () => {
  const db = fresh();
  const docs = db.prepare("SELECT COUNT(*) AS n FROM legal_documents").get() as { n: number };
  const versions = db.prepare("SELECT COUNT(*) AS n FROM legal_document_versions WHERE status='published'").get() as {
    n: number;
  };
  assert.equal(Number(docs.n), 15);
  assert.equal(Number(versions.n), 15);

  db.prepare(
    "INSERT INTO legal_documents(slug,title,current_version,updated_at) VALUES('test-policy','Test policy',1,'2026-12-21T00:00:00Z')",
  ).run();
  db.prepare(
    "INSERT INTO legal_document_versions(id,slug,version,title,intro,sections_json,status,created_at) VALUES('ldv1','test-policy',1,'Test','Intro','[]','published','2026-12-21T00:00:00Z')",
  ).run();
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO legal_document_versions(id,slug,version,title,intro,sections_json,status,created_at) VALUES('ldv2','test-policy',1,'Test','Intro','[]','draft','2026-12-21T00:00:00Z')",
      )
      .run(),
  );
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO legal_document_versions(id,slug,version,title,intro,sections_json,status,created_at) VALUES('ldv3','test-policy',2,'Test','Intro','[]','live','2026-12-21T00:00:00Z')",
      )
      .run(),
  );
  db.prepare("DELETE FROM legal_documents WHERE slug='test-policy'").run();
  const left = db.prepare("SELECT COUNT(*) AS n FROM legal_document_versions WHERE slug='test-policy'").get() as {
    n: number;
  };
  assert.equal(Number(left.n), 0);
  db.close();
});

test("support tickets enforce unique references and cascade messages", () => {
  const db = fresh();
  db.prepare(
    "INSERT INTO support_tickets(id,channel,state,subject,created_at,reference,category,priority,full_name,email,message,complaint,updated_at) VALUES('tkt1','web','open','Test','2026-12-21T00:00:00Z','SUP-20261221-ABC123','order','normal','Test User','test@example.com','Help','0','2026-12-21T00:00:00Z')",
  ).run();
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO support_tickets(id,channel,state,subject,created_at,reference,category,priority) VALUES('tkt2','web','open','Other','2026-12-21T00:00:00Z','SUP-20261221-ABC123','order','normal')",
      )
      .run(),
  );
  db.prepare(
    "INSERT INTO support_ticket_messages(id,ticket_id,author_kind,author_name,body,created_at) VALUES('msg1','tkt1','customer','Test User','Help','2026-12-21T00:00:00Z')",
  ).run();
  assert.throws(() =>
    db
      .prepare(
        "INSERT INTO support_ticket_messages(id,ticket_id,author_kind,body,created_at) VALUES('msg2','tkt1','robot','Nope','2026-12-21T00:00:00Z')",
      )
      .run(),
  );
  db.prepare("DELETE FROM support_tickets WHERE id='tkt1'").run();
  const left = db.prepare("SELECT COUNT(*) AS n FROM support_ticket_messages WHERE ticket_id='tkt1'").get() as { n: number };
  assert.equal(Number(left.n), 0);
  db.close();
});
