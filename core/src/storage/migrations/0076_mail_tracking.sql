-- Optional opt-in open and link tracking for sent messages (self-hosted endpoint).
CREATE TABLE tracked_messages (
  id TEXT PRIMARY KEY,
  email_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  subject TEXT NOT NULL DEFAULT '',
  recipient_summary TEXT NOT NULL DEFAULT '',
  open_token TEXT NOT NULL UNIQUE,
  track_opens INTEGER NOT NULL DEFAULT 0 CHECK (track_opens IN (0, 1)),
  track_links INTEGER NOT NULL DEFAULT 0 CHECK (track_links IN (0, 1)),
  open_count INTEGER NOT NULL DEFAULT 0,
  click_count INTEGER NOT NULL DEFAULT 0,
  last_event_at TEXT,
  created_at TEXT NOT NULL
) STRICT;

CREATE TABLE tracking_events (
  id TEXT PRIMARY KEY,
  tracked_message_id TEXT NOT NULL REFERENCES tracked_messages(id) ON DELETE CASCADE,
  event_kind TEXT NOT NULL CHECK (event_kind IN ('open', 'click')),
  target_url TEXT,
  user_agent TEXT,
  occurred_at TEXT NOT NULL
) STRICT;

CREATE INDEX idx_tracking_events_message
  ON tracking_events (tracked_message_id, occurred_at DESC);
