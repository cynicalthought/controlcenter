CREATE TABLE IF NOT EXISTS purchase_sync (
  source TEXT PRIMARY KEY CHECK (source IN ('amazon_uk', 'amazon_de', 'ebay', 'skroutz')),
  ok INTEGER NOT NULL CHECK (ok IN (0, 1)),
  checked_at INTEGER NOT NULL,
  last_ok_at INTEGER
) STRICT;
