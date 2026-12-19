-- 020_page_events.sql
-- Anonymous, GDPR-friendly page-view analytics.
-- No personal data: visitor_id is an anonymous UUID generated client-side
-- (stored in localStorage, not a cookie). No IP addresses, no emails.

CREATE TABLE IF NOT EXISTS page_events (
  id BIGSERIAL PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  path TEXT NOT NULL,
  referrer TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_page_events_created ON page_events (created_at);
CREATE INDEX IF NOT EXISTS idx_page_events_path ON page_events (path);
CREATE INDEX IF NOT EXISTS idx_page_events_visitor ON page_events (visitor_id);
