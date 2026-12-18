-- CSMS schema v0.1 for Cloudflare D1 (SQLite). Money is INTEGER cents. Timestamps are ISO-8601 UTC text.
-- Personal information is minimised: identity documents, FICA data and bank details are never stored (Nedbank holds them).
PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY, auth_id TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL, mobile TEXT,
  full_name TEXT, language TEXT NOT NULL DEFAULT 'en' CHECK (language IN ('en','zu','af')),
  marketing_consent INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, deleted_at TEXT
);
CREATE TABLE staff (
  user_id TEXT PRIMARY KEY REFERENCES users(id), role TEXT NOT NULL CHECK (role IN ('agent','manager','finance','mgmt','qs')),
  active INTEGER NOT NULL DEFAULT 1, totp_enrolled INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE addresses (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), label TEXT, line1 TEXT NOT NULL, suburb TEXT, town TEXT NOT NULL,
  province TEXT NOT NULL, postal_code TEXT, lat REAL, lng REAL
);
CREATE TABLE suppliers (
  id TEXT PRIMARY KEY, legal_name TEXT NOT NULL, reg_number TEXT, vat_number TEXT, status TEXT NOT NULL DEFAULT 'onboarding'
    CHECK (status IN ('onboarding','active','suspended','ended')), agreement_signed_at TEXT, bank_verified_at TEXT,
  order_channel TEXT CHECK (order_channel IN ('email','portal','whatsapp')), order_contact TEXT
);
CREATE TABLE product_classes (id TEXT PRIMARY KEY, name TEXT NOT NULL, department TEXT NOT NULL, image_key TEXT);
CREATE TABLE products (
  id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES product_classes(id), supplier_id TEXT REFERENCES suppliers(id),
  name TEXT NOT NULL, spec TEXT, unit TEXT NOT NULL, step INTEGER NOT NULL DEFAULT 1, base_price_cents INTEGER NOT NULL CHECK (base_price_cents >= 0),
  heavy INTEGER NOT NULL DEFAULT 0, pargo_eligible INTEGER NOT NULL DEFAULT 0, department TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
  datasheet_key TEXT, image_key TEXT
);
CREATE INDEX idx_products_dept ON products(department, active);
CREATE TABLE product_relations (product_id TEXT NOT NULL REFERENCES products(id), related_id TEXT NOT NULL REFERENCES products(id), kind TEXT NOT NULL DEFAULT 'goes_with', PRIMARY KEY (product_id, related_id, kind));
CREATE TABLE templates (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','validated','retired')),
  validated_by TEXT, validated_role TEXT CHECK (validated_role IN ('qs','mgmt')), validated_at TEXT, definition_json TEXT NOT NULL
);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL);

CREATE TABLE quotes (
  id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','locked','expired','ordered')),
  labour_mode TEXT NOT NULL DEFAULT 'inside_loan' CHECK (labour_mode IN ('inside_loan','paid_separately')),
  materials_cents INTEGER NOT NULL, labour_cents INTEGER NOT NULL, surcharge_cents INTEGER NOT NULL, consultation_fee_cents INTEGER NOT NULL,
  orchestration_fee_cents INTEGER NOT NULL, total_cents INTEGER NOT NULL, fee_config_json TEXT NOT NULL,
  locked_at TEXT, expires_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE quote_lines (
  id TEXT PRIMARY KEY, quote_id TEXT NOT NULL REFERENCES quotes(id) ON DELETE CASCADE, product_id TEXT REFERENCES products(id), template_id TEXT,
  description TEXT NOT NULL, quantity INTEGER NOT NULL CHECK (quantity > 0), unit_price_cents INTEGER NOT NULL, line_cents INTEGER NOT NULL,
  tier TEXT CHECK (tier IN ('essential','recommended','optional')), labour_in_loan INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE orders (
  id TEXT PRIMARY KEY, order_ref TEXT UNIQUE NOT NULL, quote_id TEXT NOT NULL REFERENCES quotes(id), user_id TEXT NOT NULL REFERENCES users(id),
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','quoted','credit_pending','credit_approved','funds_received','suppliers_ordered','in_delivery','delivered','closed','credit_declined','cancelled','unwinding')),
  total_cents INTEGER NOT NULL, delivery_address_id TEXT REFERENCES addresses(id), referrer_code TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX idx_orders_state ON orders(state, updated_at);
CREATE TABLE loans (
  id TEXT PRIMARY KEY, order_id TEXT UNIQUE NOT NULL REFERENCES orders(id), lender TEXT NOT NULL DEFAULT 'nedbank', lender_ref TEXT, loan_ref TEXT,
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','intent_created','bank_checked','offers_ready','accepted','loan_created','funds_received','unwinding','closed','declined','abandoned','failed')),
  amount_cents INTEGER NOT NULL, term_months INTEGER CHECK (term_months BETWEEN 6 AND 72), insurance_accepted INTEGER NOT NULL DEFAULT 0,
  last_polled_at TEXT, next_poll_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE lender_calls (id TEXT PRIMARY KEY, order_ref TEXT NOT NULL, method TEXT NOT NULL, idempotency_key TEXT UNIQUE NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL); -- no personal data
CREATE TABLE funds_receipts (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), amount_cents INTEGER NOT NULL, recorded_by TEXT NOT NULL REFERENCES users(id),
  bank_reference TEXT, received_at TEXT NOT NULL
);
CREATE TABLE supplier_orders (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  state TEXT NOT NULL DEFAULT 'placed' CHECK (state IN ('placed','confirmed','dispatched','delivered','failed','remedied','cancelled')),
  amount_cents INTEGER NOT NULL, confirmed_at TEXT, delivered_at TEXT, proof_key TEXT
);
CREATE TABLE supplier_payments (
  id TEXT PRIMARY KEY, supplier_order_id TEXT NOT NULL REFERENCES supplier_orders(id), amount_cents INTEGER NOT NULL,
  prepared_by TEXT NOT NULL REFERENCES users(id), approved_by TEXT REFERENCES users(id), paid_at TEXT, due_by TEXT NOT NULL, -- due within 24h of funds received
  CHECK (approved_by IS NULL OR approved_by <> prepared_by) -- two-person rule
);
CREATE TABLE creators (id TEXT PRIMARY KEY, user_id TEXT UNIQUE NOT NULL REFERENCES users(id), mode TEXT NOT NULL CHECK (mode IN ('voucher','cash')), payout_verified_at TEXT);
CREATE TABLE earnings (
  id TEXT PRIMARY KEY, creator_id TEXT NOT NULL REFERENCES creators(id), order_id TEXT NOT NULL UNIQUE REFERENCES orders(id), -- one reward per order
  basis_cents INTEGER NOT NULL, rate_bp INTEGER NOT NULL, amount_cents INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','paid')),
  created_at TEXT NOT NULL
);
CREATE TABLE audit_log (id TEXT PRIMARY KEY, at TEXT NOT NULL, actor_id TEXT, actor_role TEXT, action TEXT NOT NULL, entity TEXT NOT NULL, entity_id TEXT, detail_json TEXT);
CREATE TABLE consents (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), kind TEXT NOT NULL, version TEXT NOT NULL, granted_at TEXT NOT NULL, revoked_at TEXT);
CREATE TABLE support_tickets (id TEXT PRIMARY KEY, user_id TEXT REFERENCES users(id), order_id TEXT REFERENCES orders(id), channel TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'open', subject TEXT, created_at TEXT NOT NULL);
