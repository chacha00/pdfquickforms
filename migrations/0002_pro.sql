-- PDFQuick Forms Pro: a one-time "pro" product (lifetime license; still no subscriptions).
-- SQLite can't change a CHECK constraint in place, so the products table is rebuilt
-- (SQLite's documented table-rebuild procedure). purchases.product_id keeps pointing at
-- "products" by name; foreign keys are checked at the end of the migration's transaction.
PRAGMA defer_foreign_keys = true;

CREATE TABLE products_new (
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('template_pack', 'credits', 'pro')),
  name        TEXT NOT NULL,
  amount      INTEGER NOT NULL CHECK (amount > 0),   -- minor units (cents)
  currency    TEXT NOT NULL,
  active      INTEGER NOT NULL DEFAULT 1,
  updated_at  TEXT NOT NULL
);
INSERT INTO products_new (id, kind, name, amount, currency, active, updated_at)
  SELECT id, kind, name, amount, currency, active, updated_at FROM products;
DROP TABLE products;
ALTER TABLE products_new RENAME TO products;

PRAGMA defer_foreign_keys = false;
