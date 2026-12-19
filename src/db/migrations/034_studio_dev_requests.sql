-- 034: Studio — richieste allo sviluppatore ("Note per lo sviluppatore").
-- I titolari scrivono suggerimenti/necessita' dalla tab Impostazioni; la riga
-- e' il record durevole, una email transazionale avvisa l'inbox del business.
CREATE TABLE IF NOT EXISTS studio_dev_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  studio_account_id uuid NOT NULL REFERENCES studio_accounts(id) ON DELETE CASCADE,
  note text NOT NULL,
  status text NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS studio_dev_requests_account_idx ON studio_dev_requests (studio_account_id, created_at DESC);
