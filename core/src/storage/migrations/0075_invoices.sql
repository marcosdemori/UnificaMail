-- Local invoice / Nota Fiscal ledger extracted from messages and attachments.
CREATE TABLE invoices (
  id TEXT PRIMARY KEY,
  email_id TEXT REFERENCES messages(id) ON DELETE SET NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  issuer_name TEXT NOT NULL,
  issuer_document TEXT,
  invoice_number TEXT,
  access_key TEXT,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'BRL',
  issued_at TEXT,
  due_at TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'archived')),
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE INDEX idx_invoices_account_status
  ON invoices (account_id, status, due_at);

CREATE INDEX idx_invoices_email
  ON invoices (email_id)
  WHERE email_id IS NOT NULL;
