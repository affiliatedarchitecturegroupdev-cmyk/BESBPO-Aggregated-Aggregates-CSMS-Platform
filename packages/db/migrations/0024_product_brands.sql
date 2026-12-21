-- GRW-002: brand directory and compare filters.
ALTER TABLE products ADD COLUMN brand TEXT NOT NULL DEFAULT 'BuildMax';
CREATE INDEX idx_products_brand ON products(brand, active);
