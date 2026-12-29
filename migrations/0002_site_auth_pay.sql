CREATE TABLE IF NOT EXISTS shipsite_sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  user_email TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_sessions_token ON shipsite_sessions(token_hash);

CREATE TABLE IF NOT EXISTS shipsite_auth_identities (
  sub TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  name TEXT,
  picture TEXT,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_oauth_states (
  state_hash TEXT PRIMARY KEY,
  code_verifier TEXT NOT NULL,
  return_to TEXT NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  used_at_ms INTEGER
);

CREATE TABLE IF NOT EXISTS shipsite_stripe_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT,
  created_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_sub TEXT,
  buyer_email TEXT,
  tier_id TEXT,
  tier TEXT NOT NULL,
  status TEXT NOT NULL,
  stripe_session_id TEXT,
  stripe_payment_intent_id TEXT,
  stripe_subscription_id TEXT,
  amount_paid_usd REAL,
  amount_total INTEGER,
  currency TEXT,
  livemode INTEGER,
  refund_id TEXT,
  refunded_at TEXT,
  last_event_id TEXT,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_site_orders_session ON orders(stripe_session_id);

CREATE TABLE IF NOT EXISTS plans (
  user_id TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  order_id TEXT,
  tier_id TEXT,
  expires_at INTEGER,
  source TEXT
);
