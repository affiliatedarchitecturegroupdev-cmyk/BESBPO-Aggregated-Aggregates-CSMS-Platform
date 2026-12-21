-- GRW-005: supplier sponsored cards with moderation and scheduling.
CREATE TABLE sponsored_cards (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  supplier_id TEXT REFERENCES suppliers(id),
  product_id TEXT REFERENCES products(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_url TEXT NOT NULL,
  placement TEXT NOT NULL DEFAULT 'home' CHECK (placement IN ('home','search','product')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','paused')),
  moderation_note TEXT,
  submitted_by TEXT NOT NULL,
  reviewed_by TEXT,
  reviewed_at TEXT,
  starts_at TEXT,
  ends_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_sponsored_cards_queue ON sponsored_cards(status, created_at ASC);
CREATE INDEX idx_sponsored_cards_placement ON sponsored_cards(placement, status, starts_at, ends_at);
