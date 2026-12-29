-- Shipsite's own measurement events (client-reported, /api/_site/events).
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT NOT NULL,
  props TEXT,
  occurred_at TEXT NOT NULL,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_occurred ON shipsite_events(occurred_at);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_sid ON shipsite_events(sid);
