CREATE TABLE ai_usage (
  provider TEXT PRIMARY KEY CHECK (provider IN ('claude', 'codex', 'antigravity', 'cursor')),
  checked_at INTEGER NOT NULL CHECK (checked_at >= 0 AND checked_at <= 4102444800000),
  windows_json TEXT NOT NULL CHECK (length(windows_json) <= 2000),
  updated_at INTEGER NOT NULL CHECK (updated_at >= 0 AND updated_at <= 4102444800000)
) STRICT;
