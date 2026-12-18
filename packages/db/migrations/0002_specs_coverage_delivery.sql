-- Product spec rows shown in the "Specs and details" sheet, coverage towns, and the delivery method chosen at checkout.
CREATE TABLE product_specs (
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sort INTEGER NOT NULL DEFAULT 0,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (product_id, label)
);
CREATE INDEX idx_product_specs ON product_specs(product_id, sort);

CREATE TABLE coverage_towns (
  id TEXT PRIMARY KEY,
  town TEXT NOT NULL,
  province TEXT NOT NULL,
  lead_time TEXT NOT NULL,
  fulfilment TEXT NOT NULL
);

ALTER TABLE orders ADD COLUMN delivery_method TEXT NOT NULL DEFAULT 'delivery';
