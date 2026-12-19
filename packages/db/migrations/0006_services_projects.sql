-- Wave 3 services: quote builder, project portals, small works and maintenance plans.
CREATE TABLE service_quotes (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  materials_cents INTEGER NOT NULL CHECK (materials_cents >= 0),
  design_cents INTEGER NOT NULL DEFAULT 0,
  approvals_cents INTEGER NOT NULL DEFAULT 0,
  contingency_cents INTEGER NOT NULL DEFAULT 0,
  labour_cents INTEGER NOT NULL DEFAULT 0,
  low_cents INTEGER NOT NULL,
  high_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','quotation_read')),
  quotation_filename TEXT,
  parsed_lines_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  order_id TEXT REFERENCES orders(id),
  user_id TEXT REFERENCES users(id),
  name TEXT NOT NULL,
  ref TEXT UNIQUE NOT NULL,
  phase INTEGER NOT NULL DEFAULT 0 CHECK (phase BETWEEN 0 AND 4),
  budget_json TEXT NOT NULL DEFAULT '[]',
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_projects_user ON projects(user_id, updated_at);

CREATE TABLE project_tasks (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  phase INTEGER NOT NULL CHECK (phase BETWEEN 0 AND 4),
  label TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_project_tasks ON project_tasks(project_id, phase, sort);

CREATE TABLE project_updates (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  body TEXT NOT NULL
);
CREATE TABLE project_payments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  detail TEXT,
  paid_at TEXT NOT NULL
);
CREATE TABLE project_docs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  url TEXT,
  added_at TEXT NOT NULL
);
CREATE TABLE project_messages (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  author TEXT NOT NULL,
  body TEXT NOT NULL
);

CREATE TABLE small_works (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id),
  title TEXT NOT NULL,
  town TEXT NOT NULL,
  budget_cents INTEGER NOT NULL CHECK (budget_cents > 0),
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','awarded','closed')),
  accepted_bid_id TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_small_works_state ON small_works(state, created_at);

CREATE TABLE small_work_bids (
  id TEXT PRIMARY KEY,
  job_id TEXT NOT NULL REFERENCES small_works(id) ON DELETE CASCADE,
  installer TEXT NOT NULL,
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  days INTEGER NOT NULL CHECK (days > 0),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_small_work_bids ON small_work_bids(job_id, created_at);

CREATE TABLE maintenance_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  period TEXT NOT NULL CHECK (period IN ('month','quarter','year')),
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE maintenance_subscriptions (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL REFERENCES maintenance_plans(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','cancelled')),
  started_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, plan_id)
);

INSERT OR IGNORE INTO projects (id, user_id, name, ref, phase, budget_json, is_demo, created_at, updated_at) VALUES
  ('proj_demo', NULL, 'Garage, Durban', 'A-1042', 2,
   '[["Materials",12000000],["Labour (35%)",4200000],["Design and project management",1200000],["Approvals",300000],["Contingency",900000]]',
   1, '2026-12-19T08:00:00Z', '2026-12-19T08:00:00Z');
INSERT OR IGNORE INTO project_tasks (id, project_id, phase, label, done, sort) VALUES
  ('pt_d1','proj_demo',0,'Site measure and brief',1,10),
  ('pt_d2','proj_demo',0,'Draft drawings',1,20),
  ('pt_d3','proj_demo',0,'Council approval submitted',1,30),
  ('pt_d4','proj_demo',1,'Application submitted',1,10),
  ('pt_d5','proj_demo',1,'Offer accepted',1,20),
  ('pt_d6','proj_demo',1,'Funds received by Aggregated Aggregates',1,30),
  ('pt_d7','proj_demo',2,'Supplier stock confirmed',1,10),
  ('pt_d8','proj_demo',2,'Supplier paid within 24h',0,20),
  ('pt_d9','proj_demo',2,'Delivered to site',0,30),
  ('pt_d10','proj_demo',3,'Builder appointed',0,10),
  ('pt_d11','proj_demo',3,'Foundations and walls',0,20),
  ('pt_d12','proj_demo',3,'Roof and finishes',0,30),
  ('pt_d13','proj_demo',4,'Final inspection',0,10),
  ('pt_d14','proj_demo',4,'Snag list cleared',0,20),
  ('pt_d15','proj_demo',4,'Handover pack issued',0,30);
INSERT OR IGNORE INTO project_updates (id, project_id, at, body) VALUES
  ('pu_d1','proj_demo','2026-12-17T08:00:00Z','Foundations marked out and inspected.'),
  ('pu_d2','proj_demo','2026-12-19T08:00:00Z','Cement and bricks confirmed by supplier.');
INSERT OR IGNORE INTO project_payments (id, project_id, label, amount_cents, detail, paid_at) VALUES
  ('pp_d1','proj_demo','Supplier: bricks and cement',3845000,'Paid by EFT, ref A-1042-S1','2026-12-18T10:00:00Z'),
  ('pp_d2','proj_demo','Council fees',300000,'Paid on your behalf','2026-12-16T09:00:00Z');
INSERT OR IGNORE INTO project_docs (id, project_id, label, url, added_at) VALUES
  ('pd_d1','proj_demo','Approved plans.pdf',NULL,'2026-12-15T09:00:00Z'),
  ('pd_d2','proj_demo','Signed building contract (JBCC).pdf',NULL,'2026-12-16T09:00:00Z'),
  ('pd_d3','proj_demo','Nedbank offer summary.pdf',NULL,'2026-12-16T10:00:00Z'),
  ('pd_d4','proj_demo','Supplier agreement summary.pdf',NULL,'2026-12-17T09:00:00Z');
INSERT OR IGNORE INTO project_messages (id, project_id, at, author, body) VALUES
  ('pm_d1','proj_demo','2026-12-19T08:30:00Z','Site manager','Bricks are on site. Walls start Monday.');

INSERT OR IGNORE INTO small_works (id, user_id, title, town, budget_cents, state, accepted_bid_id, is_demo, created_at) VALUES
  ('work_demo', NULL, 'Replace geyser', 'Umhlanga', 650000, 'open', NULL, 1, '2026-12-18T08:00:00Z');
INSERT OR IGNORE INTO small_work_bids (id, job_id, installer, amount_cents, days, created_at) VALUES
  ('bid_d1','work_demo','Bellwether SWE Plumbers',620000,2,'2026-12-18T09:00:00Z'),
  ('bid_d2','work_demo','Coastal Plumbing Co',590000,3,'2026-12-18T10:00:00Z'),
  ('bid_d3','work_demo','Quick Flow',690000,1,'2026-12-18T11:00:00Z');

INSERT OR IGNORE INTO maintenance_plans (id, name, description, price_cents, period, active) VALUES
  ('plan_pool','Pool care','Weekly clean and chemicals',65000,'month',1),
  ('plan_drains','Drain care','Annual jetting and camera check',140000,'year',1),
  ('plan_roof','Roof inspection','Yearly check and gutter clear',95000,'year',1),
  ('plan_paint','Painting refresh','External wash and touch-up',220000,'quarter',1),
  ('plan_garden','Lawn and garden','Garlaws, monthly or quarterly',48000,'month',1),
  ('plan_electrical','Electrical and solar check','Test, thermal scan and report',110000,'year',1);
