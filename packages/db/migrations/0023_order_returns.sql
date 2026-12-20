-- GRW-004: self-service returns and exchanges after delivery.
CREATE TABLE order_returns (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL REFERENCES orders(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  order_ref TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('return','exchange')),
  reason TEXT NOT NULL,
  detail TEXT,
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested','approved','rejected','received','refunded','exchanged','cancelled')),
  refund_method TEXT CHECK (refund_method IN ('original_card','eft','credit_note')),
  refund_cents INTEGER NOT NULL DEFAULT 0 CHECK (refund_cents >= 0),
  resolution_note TEXT,
  requested_at TEXT NOT NULL,
  decided_at TEXT,
  received_at TEXT,
  completed_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_order_returns_order ON order_returns(order_id, requested_at DESC);
CREATE INDEX idx_order_returns_queue ON order_returns(status, requested_at ASC);
CREATE TABLE order_return_lines (
  id TEXT PRIMARY KEY,
  return_id TEXT NOT NULL REFERENCES order_returns(id) ON DELETE CASCADE,
  product_id TEXT REFERENCES products(id),
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL,
  line_cents INTEGER NOT NULL
);
CREATE INDEX idx_order_return_lines_return ON order_return_lines(return_id);
CREATE TABLE order_return_events (
  id TEXT PRIMARY KEY,
  return_id TEXT NOT NULL REFERENCES order_returns(id) ON DELETE CASCADE,
  at TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  status TEXT NOT NULL,
  note TEXT
);
CREATE INDEX idx_order_return_events_return ON order_return_events(return_id, at);
