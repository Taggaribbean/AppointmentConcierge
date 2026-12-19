-- 042: Studio — invio email dalle liste (tab Liste).
-- Ogni invio viene registrato: account, lista, oggetto, conteggi.
CREATE TABLE IF NOT EXISTS studio_email_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_account_id uuid NOT NULL REFERENCES studio_accounts(id) ON DELETE CASCADE,
  list_id uuid REFERENCES studio_lists(id) ON DELETE SET NULL,
  list_name text NOT NULL DEFAULT '',
  subject text NOT NULL,
  total_count int NOT NULL DEFAULT 0,
  sent_count int NOT NULL DEFAULT 0,
  skipped_count int NOT NULL DEFAULT 0,
  error_count int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_email_sends_account_idx
  ON studio_email_sends (studio_account_id, created_at DESC);
