-- Per-email AI triage annotations (short note, priority, suggested tags).
CREATE TABLE email_ai_annotations (
  email_id TEXT PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  summary_note TEXT NOT NULL,
  category_label TEXT,
  suggested_tags_json TEXT NOT NULL DEFAULT '[]',
  model_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE INDEX idx_email_ai_annotations_account_priority
  ON email_ai_annotations (account_id, priority);
