-- Scheduled email funnel (welcome/nurture/post-purchase follow-ups).
-- Does NOT touch the pending_emails queue: rows are moved into
-- pending_emails by flushDueScheduledEmails() when their send_at time is reached.
CREATE TABLE IF NOT EXISTS scheduled_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  to_email TEXT NOT NULL,
  name TEXT,
  kind TEXT NOT NULL,
  send_at TIMESTAMPTZ NOT NULL,
  subject TEXT NOT NULL,
  html_body TEXT NOT NULL,
  text_body TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'queued', 'dropped')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scheduled_emails_due_idx ON scheduled_emails (status, send_at);
