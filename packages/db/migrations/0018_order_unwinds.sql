-- ORD-003: one recorded unwind per order, with supplier recovery and lender repayment.
CREATE TABLE order_unwinds (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','awaiting_lender','completed')),
  materials_paid_to_suppliers_cents INTEGER NOT NULL CHECK (materials_paid_to_suppliers_cents >= 0),
  unspent_funds_cents INTEGER NOT NULL CHECK (unspent_funds_cents >= 0),
  returnable_share_percent INTEGER NOT NULL CHECK (returnable_share_percent BETWEEN 0 AND 100),
  handling_fee_percent INTEGER NOT NULL CHECK (handling_fee_percent BETWEEN 0 AND 100),
  resale_recovery_percent INTEGER NOT NULL CHECK (resale_recovery_percent BETWEEN 0 AND 100),
  cancellation_penalty_cents INTEGER NOT NULL CHECK (cancellation_penalty_cents >= 0),
  refunded_cents INTEGER NOT NULL CHECK (refunded_cents >= 0),
  resale_cents INTEGER NOT NULL CHECK (resale_cents >= 0),
  recovered_cents INTEGER NOT NULL CHECK (recovered_cents >= 0),
  lost_cents INTEGER NOT NULL CHECK (lost_cents >= 0),
  send_to_lender_cents INTEGER NOT NULL CHECK (send_to_lender_cents >= 0),
  customer_owes_company_cents INTEGER NOT NULL CHECK (customer_owes_company_cents >= 0),
  supplier_notes TEXT,
  actual_supplier_recovery_cents INTEGER CHECK (actual_supplier_recovery_cents >= 0),
  actual_send_to_lender_cents INTEGER CHECK (actual_send_to_lender_cents >= 0),
  actual_customer_owes_company_cents INTEGER CHECK (actual_customer_owes_company_cents >= 0),
  lender_refund_ref TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  completed_by TEXT,
  completed_at TEXT
);
CREATE INDEX idx_order_unwinds_status ON order_unwinds(status, updated_at);
