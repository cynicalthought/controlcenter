CREATE TABLE IF NOT EXISTS purchases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item TEXT NOT NULL,
  store TEXT NOT NULL CHECK (store IN ('amazon', 'ebay', 'skroutz', 'other')),
  store_other TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('ordered', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'returned', 'cancelled')),
  cost_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL CHECK (currency IN ('EUR', 'GBP', 'USD')) DEFAULT 'EUR',
  order_date TEXT NOT NULL DEFAULT '',
  expected_date TEXT NOT NULL DEFAULT '',
  order_number TEXT NOT NULL DEFAULT '',
  tracking_number TEXT NOT NULL DEFAULT '',
  tracking_url TEXT NOT NULL DEFAULT '',
  order_url TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
