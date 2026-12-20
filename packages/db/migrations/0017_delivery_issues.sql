-- Delivery partner is chosen by AA, never by the customer. Failed deliveries stay in_delivery and AA remedies them.
ALTER TABLE orders ADD COLUMN delivery_partner TEXT;
UPDATE orders SET delivery_partner = CASE WHEN delivery_method='collect' THEN 'collection' ELSE 'besbpo_fleet' END;

CREATE TABLE delivery_issues (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('missing','damaged','delayed','wrong')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved')),
  remedy TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT
);
CREATE INDEX idx_delivery_issues_order ON delivery_issues(order_id, created_at);
CREATE INDEX idx_delivery_issues_status ON delivery_issues(status, created_at);
