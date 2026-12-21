-- GRW-003: loyalty points, closed-loop vouchers and customer referral codes.
CREATE TABLE loyalty_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  points_balance INTEGER NOT NULL DEFAULT 0 CHECK (points_balance >= 0),
  lifetime_points INTEGER NOT NULL DEFAULT 0 CHECK (lifetime_points >= 0),
  referral_code TEXT UNIQUE NOT NULL,
  referred_by_user_id TEXT REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE loyalty_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  order_id TEXT REFERENCES orders(id),
  points INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('earn','redeem','referral','adjustment')),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_loyalty_entries_user ON loyalty_entries(user_id, created_at DESC);
CREATE UNIQUE INDEX idx_loyalty_one_earn ON loyalty_entries(user_id, order_id, kind) WHERE order_id IS NOT NULL AND kind='earn';
CREATE UNIQUE INDEX idx_loyalty_one_referral ON loyalty_entries(user_id, order_id, kind) WHERE order_id IS NOT NULL AND kind='referral';

CREATE TABLE vouchers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('loyalty','creator','campaign','referral')),
  value_cents INTEGER NOT NULL CHECK (value_cents > 0),
  min_spend_cents INTEGER NOT NULL DEFAULT 0 CHECK (min_spend_cents >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','redeemed','expired','void')),
  expires_at TEXT NOT NULL,
  redeemed_order_id TEXT REFERENCES orders(id),
  created_at TEXT NOT NULL,
  redeemed_at TEXT
);
CREATE INDEX idx_vouchers_user ON vouchers(user_id, status, expires_at);
CREATE INDEX idx_vouchers_code ON vouchers(code, status);

ALTER TABLE quotes ADD COLUMN discount_cents INTEGER NOT NULL DEFAULT 0;
ALTER TABLE quotes ADD COLUMN voucher_code TEXT;
