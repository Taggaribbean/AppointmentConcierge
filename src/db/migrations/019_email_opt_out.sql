-- GDPR mailing consent (owner request, 13/08/2026)
-- 1) One-click unsubscribe: every queued email carries a link to /unsubscribe
--    and this table records the addresses that opted out (suppression).
CREATE TABLE IF NOT EXISTS email_opt_outs (
  email TEXT PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- 2) Simple abuse protection for the unsubscribe endpoint: max 5 calls/hour/email.
CREATE TABLE IF NOT EXISTS unsubscribe_attempts (
  email TEXT NOT NULL,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_unsubscribe_attempts ON unsubscribe_attempts (email, attempted_at);
-- 3) Documented marketing consent on the contact form (checkbox never pre-checked).
ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN NOT NULL DEFAULT false;
-- 4) Documented marketing consent given at login (opt-in, never pre-checked).
ALTER TABLE users ADD COLUMN IF NOT EXISTS marketing_consent BOOLEAN NOT NULL DEFAULT false;
