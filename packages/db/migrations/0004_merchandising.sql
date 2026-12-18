-- Catalogue imagery and data-driven merchandising rails.
ALTER TABLE products ADD COLUMN created_at TEXT;
UPDATE products SET created_at = datetime('2026-12-01', '+' || (rowid % 17) || ' days') WHERE created_at IS NULL;

CREATE TABLE merchandising_rails (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('best_sellers','new_arrivals','budget','recently_viewed')),
  title TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  config_json TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT REFERENCES users(id),
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_merch_rails_active ON merchandising_rails(active, position);
CREATE INDEX idx_products_created ON products(created_at);

INSERT OR IGNORE INTO merchandising_rails(id,kind,title,position,config_json,active,updated_at) VALUES
  ('rail_best','best_sellers','Best sellers',10,'{"limit":8}',1,'2026-12-18T00:00:00Z'),
  ('rail_new','new_arrivals','New arrivals',20,'{"limit":8}',1,'2026-12-18T00:00:00Z'),
  ('rail_budget_low','budget','Under R250 a month',30,'{"maxMonthlyCents":25000,"limit":8}',1,'2026-12-18T00:00:00Z'),
  ('rail_budget_mid','budget','R250 to R600 a month',40,'{"minMonthlyCents":25000,"maxMonthlyCents":60000,"limit":8}',1,'2026-12-18T00:00:00Z'),
  ('rail_recent','recently_viewed','Recently viewed',50,'{"limit":8}',1,'2026-12-18T00:00:00Z');
