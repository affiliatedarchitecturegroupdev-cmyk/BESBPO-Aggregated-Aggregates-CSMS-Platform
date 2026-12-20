-- GRW-001: verified-purchaser reviews with moderation.
CREATE TABLE product_reviews (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  order_id TEXT NOT NULL REFERENCES orders(id),
  order_ref TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  moderated_by TEXT,
  moderated_at TEXT,
  moderation_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (user_id, product_id, order_id)
);
CREATE INDEX idx_product_reviews_public ON product_reviews(product_id, status, created_at DESC);
CREATE INDEX idx_product_reviews_queue ON product_reviews(status, created_at ASC);
