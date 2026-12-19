-- Console invoice import: a person reads a core storefront invoice, confirms the lines,
-- and only then does a quoted application exist.
CREATE TABLE invoice_imports (
  id TEXT PRIMARY KEY,
  filename TEXT NOT NULL,
  invoice_number TEXT,
  invoice_date TEXT,
  supplier_name TEXT,
  customer_email TEXT,
  customer_name TEXT,
  invoice_total_cents INTEGER NOT NULL CHECK (invoice_total_cents >= 0),
  csms_materials_cents INTEGER NOT NULL DEFAULT 0,
  csms_total_cents INTEGER NOT NULL DEFAULT 0,
  labour_mode TEXT NOT NULL DEFAULT 'paid_separately' CHECK (labour_mode IN ('inside_loan','paid_separately')),
  status TEXT NOT NULL DEFAULT 'read' CHECK (status IN ('read','confirmed','rejected')),
  lines_json TEXT NOT NULL,
  checks_json TEXT NOT NULL,
  order_id TEXT REFERENCES orders(id),
  imported_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  confirmed_at TEXT,
  confirmed_by TEXT
);
CREATE INDEX idx_invoice_imports_status ON invoice_imports(status, created_at);
CREATE UNIQUE INDEX idx_invoice_imports_confirmed_number ON invoice_imports(invoice_number)
  WHERE status='confirmed' AND invoice_number IS NOT NULL;
