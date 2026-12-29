-- Shipsite first-party events (page_view, task_start/task_complete, export,
-- extract_start/extract_complete, keywords_copied, sample_loaded). The
-- endpoint never deletes; a 90-day purge needs separate owner consent.
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_name_time ON shipsite_events (name, occurred_at);
CREATE INDEX IF NOT EXISTS idx_shipsite_events_sid ON shipsite_events (sid);
