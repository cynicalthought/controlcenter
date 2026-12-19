CREATE TABLE income_entries (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  source TEXT NOT NULL CHECK (length(source) BETWEEN 1 AND 100),
  date TEXT NOT NULL CHECK (length(date) = 10),
  country TEXT NOT NULL CHECK (country IN ('UK', 'GR')),
  currency TEXT NOT NULL CHECK (currency IN ('GBP', 'EUR')),
  gross INTEGER NOT NULL CHECK (gross BETWEEN 1 AND 99999999999),
  fees INTEGER NOT NULL CHECK (fees >= 0),
  withheld INTEGER NOT NULL CHECK (withheld >= 0),
  updated_at INTEGER NOT NULL,
  CHECK (fees + withheld <= gross)
) STRICT;
