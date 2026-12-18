CREATE TABLE ai_timers (
  provider TEXT PRIMARY KEY CHECK (provider IN ('claude', 'codex', 'antigravity', 'cursor')),
  status TEXT NOT NULL CHECK (status IN ('ready', 'limited', 'watch')),
  reset_at INTEGER CHECK (reset_at IS NULL OR (reset_at >= 0 AND reset_at <= 4102444800000)),
  window_hours INTEGER NOT NULL CHECK (window_hours BETWEEN 1 AND 744),
  note TEXT NOT NULL CHECK (length(note) <= 160),
  updated_at INTEGER NOT NULL CHECK (updated_at >= 0 AND updated_at <= 4102444800000)
) STRICT;
