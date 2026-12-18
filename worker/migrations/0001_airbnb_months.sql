CREATE TABLE airbnb_months (
  year INTEGER NOT NULL CHECK (year BETWEEN 2023 AND 2099),
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  metric TEXT NOT NULL CHECK (metric IN ('income', 'expense')),
  cents INTEGER NOT NULL CHECK (cents BETWEEN -99999999999 AND 99999999999),
  PRIMARY KEY (year, month, metric)
) STRICT;
