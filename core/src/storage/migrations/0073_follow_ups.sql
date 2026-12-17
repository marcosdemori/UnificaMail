-- Local follow-up queue ("A seguir") and sent-message reply reminders ("send-reminders").
CREATE TABLE message_follow_ups (
  id TEXT PRIMARY KEY,
  email_id TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('follow_up', 'reply_reminder')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'due', 'completed', 'replied', 'cancelled')),
  remind_at TEXT,
  note TEXT CHECK (note IS NULL OR length(note) <= 500),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(email_id, kind)
) STRICT;

CREATE INDEX idx_message_follow_ups_status_remind
  ON message_follow_ups (status, remind_at);

CREATE INDEX idx_message_follow_ups_account
  ON message_follow_ups (account_id, status);
