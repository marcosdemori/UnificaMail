-- Local calendar events populated from email .ics invites or created manually.
CREATE TABLE calendar_events (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  email_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
  uid TEXT,
  title TEXT NOT NULL,
  description TEXT,
  location TEXT,
  starts_at TEXT NOT NULL,
  ends_at TEXT,
  all_day INTEGER NOT NULL DEFAULT 0 CHECK (all_day IN (0, 1)),
  rsvp_status TEXT NOT NULL DEFAULT 'none' CHECK (rsvp_status IN ('none', 'accepted', 'tentative', 'declined')),
  organizer TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE INDEX idx_calendar_events_range
  ON calendar_events (starts_at, ends_at);

CREATE INDEX idx_calendar_events_account
  ON calendar_events (account_id, starts_at);
