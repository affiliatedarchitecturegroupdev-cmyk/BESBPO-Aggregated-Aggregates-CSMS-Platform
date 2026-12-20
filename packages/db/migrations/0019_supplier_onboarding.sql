-- SUP-001: supplier applications, agreement e-sign and bank verification before go-live.
CREATE TABLE supplier_applications (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','agreement_signed','bank_submitted','bank_verified','approved','rejected')),
  legal_name TEXT NOT NULL,
  trading_name TEXT,
  reg_number TEXT NOT NULL,
  vat_number TEXT,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  contact_mobile TEXT NOT NULL,
  address TEXT,
  categories TEXT,
  order_channel TEXT NOT NULL,
  order_contact TEXT,
  website_url TEXT,
  agreement_version TEXT,
  agreement_signature_name TEXT,
  agreement_signed_at TEXT,
  agreement_ip TEXT,
  agreement_user_agent TEXT,
  bank_account_holder TEXT,
  bank_name TEXT,
  bank_account_last4 TEXT,
  bank_branch_code TEXT,
  bank_account_type TEXT,
  bank_proof_reference TEXT,
  bank_status TEXT NOT NULL DEFAULT 'not_submitted'
    CHECK (bank_status IN ('not_submitted','submitted','verified','rejected')),
  bank_submitted_at TEXT,
  bank_verified_at TEXT,
  bank_verified_by TEXT,
  bank_note TEXT,
  supplier_id TEXT REFERENCES suppliers(id),
  reviewed_by TEXT,
  reviewed_at TEXT,
  rejection_note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_supplier_applications_status ON supplier_applications(status, created_at);
CREATE INDEX idx_supplier_applications_email ON supplier_applications(contact_email);
