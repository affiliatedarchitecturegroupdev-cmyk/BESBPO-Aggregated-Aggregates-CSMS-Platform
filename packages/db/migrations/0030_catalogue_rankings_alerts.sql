CREATE TABLE product_price_changes (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  old_price_cents INTEGER NOT NULL CHECK (old_price_cents >= 0),
  new_price_cents INTEGER NOT NULL CHECK (new_price_cents >= 0),
  reason TEXT,
  changed_by TEXT,
  changed_at TEXT NOT NULL
);
CREATE INDEX idx_price_changes_product ON product_price_changes(product_id, changed_at DESC);

CREATE TABLE product_headlines (
  class_id TEXT NOT NULL REFERENCES product_classes(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  rank INTEGER NOT NULL CHECK (rank >= 1),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'research', 'sales')),
  note TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (class_id, product_id)
);
CREATE UNIQUE INDEX idx_product_headlines_rank ON product_headlines(class_id, rank) WHERE active = 1;

CREATE TABLE price_alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  target_price_cents INTEGER CHECK (target_price_cents IS NULL OR target_price_cents >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled')),
  created_at TEXT NOT NULL,
  last_notified_at TEXT
);
CREATE UNIQUE INDEX idx_price_alerts_active ON price_alerts(user_id, product_id) WHERE status = 'active';
CREATE INDEX idx_price_alerts_product ON price_alerts(product_id, status);
